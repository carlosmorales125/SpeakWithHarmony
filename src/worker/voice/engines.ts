import { createRequire } from 'node:module';
import { join } from 'node:path';
import type * as SherpaModule from 'sherpa-onnx-node';
import type { TaughtLanguage } from '@shared/languages';
import { HEARING_RATE, SLOW_PACE, type SpeakInput } from '@shared/voice';

/** Everything here runs on the learner's computer, and audio is only ever held in memory. */
type Sherpa = typeof SherpaModule;
let sherpa: Sherpa | null = null;
/** Loaded on first use, never when the worker starts. */
const load = () => (sherpa ??= createRequire(import.meta.url)('sherpa-onnx-node') as Sherpa);

export interface SpeechEngine {
  speak(input: SpeakInput): Promise<{ samples: Float32Array<ArrayBuffer>; sampleRate: number }>;
}
export interface HearingEngine {
  /** `languages` are the only two the learner can be speaking. */
  transcribe(samples: Float32Array, languages: [TaughtLanguage, TaughtLanguage]): Promise<string>;
}
export interface ActivityEngine {
  accept(samples: Float32Array): void;
  /** Finished pieces of speech since the last call. */
  segments(): Float32Array[];
  speaking(): boolean;
  reset(): void;
}
export interface Engines {
  speech(folder: string): Promise<SpeechEngine>;
  hearing(folder: string): Promise<HearingEngine>;
  activity(folder: string): ActivityEngine;
}

/** More steps sound slightly smoother and take longer. Five make 3.9 s of speech in 0.55 s on an M2. */
const STEPS = 5;

async function speech(folder: string): Promise<SpeechEngine> {
  const { GenerationConfig, OfflineTts } = load();
  const file = (name: string) => join(folder, 'tts-supertonic-3', name);
  const tts = await OfflineTts.createAsync({
    model: {
      supertonic: {
        durationPredictor: file('duration_predictor.int8.onnx'),
        textEncoder: file('text_encoder.int8.onnx'),
        vectorEstimator: file('vector_estimator.int8.onnx'),
        vocoder: file('vocoder.int8.onnx'),
        ttsJson: file('tts.json'),
        unicodeIndexer: file('unicode_indexer.bin'),
        voiceStyle: file('voice.bin'),
      },
      ...{ numThreads: 2, provider: 'cpu', debug: 0 },
    },
    maxNumSentences: 1,
  });
  return {
    speak: ({ text, lang, speaker, slow }) =>
      tts.generateAsync({
        text,
        enableExternalBuffer: false,
        generationConfig: new GenerationConfig({
          ...{ sid: speaker, speed: slow ? SLOW_PACE : 1, numSteps: STEPS, extra: { lang } },
        }),
      }),
  };
}

async function hearing(folder: string): Promise<HearingEngine> {
  const { OfflineRecognizer } = load();
  const file = (name: string) => join(folder, 'stt-whisper-small', name);
  const config = (language: string) => ({
    featConfig: { sampleRate: HEARING_RATE, featureDim: 80 },
    modelConfig: {
      whisper: {
        encoder: file('small-encoder.int8.onnx'),
        decoder: file('small-decoder.int8.onnx'),
        language,
        task: 'transcribe' as const,
      },
      tokens: file('small-tokens.txt'),
      ...{ numThreads: 4, provider: 'cpu', debug: 0 },
    },
  });
  const recognizer = await OfflineRecognizer.createAsync(config(''));
  const decode = async (samples: Float32Array, language: string) => {
    recognizer.setConfig(config(language));
    const stream = recognizer.createStream();
    stream.acceptWaveform({ samples, sampleRate: HEARING_RATE });
    return recognizer.decodeAsync(stream);
  };
  return {
    async transcribe(samples, [known, learning]) {
      const heard = await decode(samples, '');
      if (heard.lang === known || heard.lang === learning) return heard.text;
      // An accent can sound like a third language. Then it was most likely the one being learned.
      return (await decode(samples, learning)).text;
    },
  };
}

/** Silero reads this many samples at a time. */
const WINDOW = 512;
export const LONGEST_SECONDS = 25;
/** Silero cuts off quiet beginnings and endings, such as the t of "night". This much is put back. */
const AROUND = 0.35 * HEARING_RATE;

function activity(folder: string): ActivityEngine {
  const { Vad } = load();
  const vad = new Vad(
    {
      sileroVad: {
        model: join(folder, 'vad-silero', 'silero_vad.onnx'),
        threshold: 0.5,
        // Learners pause to think, so a sentence ends later than it would for a fluent speaker.
        minSilenceDuration: 0.8,
        minSpeechDuration: 0.25,
        windowSize: WINDOW,
        maxSpeechDuration: LONGEST_SECONDS,
      },
      ...{ sampleRate: HEARING_RATE, numThreads: 1, provider: 'cpu', debug: 0 },
    },
    LONGEST_SECONDS + 5,
  );
  // Whole windows only; the rest waits for the next frames.
  let rest = new Float32Array(0);
  /** The latest sound, for what was around a piece of speech, and how much came before it. */
  let recent = new Float32Array(0);
  let before = 0;
  return {
    accept(samples) {
      const all = new Float32Array(rest.length + samples.length);
      all.set(rest);
      all.set(samples, rest.length);
      let at = 0;
      for (; at + WINDOW <= all.length; at += WINDOW) {
        vad.acceptWaveform(all.slice(at, at + WINDOW));
      }
      rest = all.slice(at);
      const joined = new Float32Array(recent.length + at);
      joined.set(recent);
      joined.set(all.subarray(0, at), recent.length);
      const old = Math.max(0, joined.length - (LONGEST_SECONDS + 5) * HEARING_RATE);
      recent = joined.slice(old);
      before += old;
    },
    segments() {
      const found: Float32Array[] = [];
      while (!vad.isEmpty()) {
        const { start, samples } = vad.front(false);
        const from = start - before;
        found.push(
          recent.slice(Math.max(0, from - AROUND), Math.max(0, from + samples.length + AROUND)),
        );
        vad.pop();
      }
      return found;
    },
    speaking: () => vad.isDetected(),
    reset() {
      rest = new Float32Array(0);
      recent = new Float32Array(0);
      before = 0;
      vad.clear();
      vad.reset();
    },
  };
}

export const sherpaEngines: Engines = { speech, hearing, activity };
