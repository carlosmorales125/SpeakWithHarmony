import type { z } from 'zod';
import type { TaughtLanguage } from '@shared/languages';
import {
  HEARING_RATE,
  type Sound,
  type SpeakInput,
  type voiceEvents,
  type VoicePart,
} from '@shared/voice';
import type { ActivityEngine, Engines, HearingEngine, SpeechEngine } from './engines';

type Emit = <E extends keyof typeof voiceEvents>(
  event: E,
  payload: z.infer<(typeof voiceEvents)[E]>,
) => void;

/** Shorter sounds are clicks and breaths. */
const SHORTEST_SECONDS = 0.3;
/** What Whisper writes for noise: lines from the videos it learned from. */
const INVENTED = [
  'thanks for watching',
  'thank you for watching',
  'please subscribe',
  'ご視聴ありがとうございました',
  'продолжение следует',
  'субтитры сделал dimatorzok',
];

/** What was said, or nothing when it holds no words. */
export function realWords(text: string): string {
  // Whisper describes sounds in brackets, such as [Music] or (applause).
  const said = text
    .replace(/\[[^\]]*\]|\([^)]*\)/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
  const plain = said
    .toLowerCase()
    .replace(/[\p{P}\p{S}]+/gu, '')
    .trim();
  return /\p{L}|\p{N}/u.test(plain) && !INVENTED.includes(plain) ? said : '';
}

/** Emoji and markup have no sound. */
export const speakable = (text: string) =>
  text
    .replace(/\p{Extended_Pictographic}|\u{FE0F}|\u{200D}|[*_#`~]/gu, '')
    .replace(/\s+/gu, ' ')
    .trim();

/** Harmony's voice and hearing, in the worker. Audio is never written or logged. */
export class VoiceService {
  private speech: { folder: string; engine: Promise<SpeechEngine> } | null = null;
  private hearing: { folder: string; engine: Promise<HearingEngine> } | null = null;
  private activity: { folder: string; engine: ActivityEngine } | null = null;
  private listening: { languages: [TaughtLanguage, TaughtLanguage] } | null = null;
  private wasSpeaking = false;
  /** One at a time: speaking and hearing share the processor. */
  private speaking: Promise<unknown> = Promise.resolve();
  private transcribing: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly engines: Engines,
    private readonly emit: Emit,
  ) {}

  speak({ folder, ...input }: SpeakInput & { folder: string }): Promise<Sound> {
    const text = speakable(input.text);
    if (!text) return Promise.resolve(null);
    const turn = this.speaking.then(async () => {
      const engine = await this.speechEngine(folder);
      const { samples, sampleRate } = await engine.speak({ ...input, text });
      return samples.length > 0 ? { samples, sampleRate } : null;
    });
    this.speaking = turn.catch(() => {});
    return turn;
  }

  async listen(input: { folder: string; languages: [TaughtLanguage, TaughtLanguage] }) {
    this.stopListening();
    const session = { languages: input.languages };
    this.listening = session;
    if (this.activity?.folder !== input.folder) {
      this.activity = { folder: input.folder, engine: this.engines.activity(input.folder) };
    }
    this.activity.engine.reset();
    // Loaded now, so the first sentence doesn't wait for it.
    await this.hearingEngine(input.folder);
  }

  stopListening(): void {
    this.listening = null;
    this.wasSpeaking = false;
    this.activity?.engine.reset();
  }

  /** False when she isn't listening. */
  frames(samples: Float32Array): boolean {
    const session = this.listening;
    if (!session || !this.activity) return false;
    const { engine, folder } = this.activity;
    engine.accept(samples);
    const speaking = engine.speaking();
    const segments = engine.segments();
    if (speaking !== this.wasSpeaking) {
      this.wasSpeaking = speaking;
      this.emit('voice:activity', { speaking });
    }
    for (const segment of segments) {
      this.transcribing = this.transcribing.then(async () => {
        if (this.listening !== session) return;
        let text = '';
        try {
          if (segment.length >= SHORTEST_SECONDS * HEARING_RATE) {
            const hearing = await this.hearingEngine(folder);
            text = realWords(await hearing.transcribe(segment, session.languages));
          }
        } catch {
          // Only the kind of failure: nothing about what was said.
          console.error('Listening failed');
        }
        if (this.listening === session) this.emit('voice:heard', { text: text.slice(0, 2_000) });
      });
    }
    return true;
  }

  /** Lets go of the model files, once whatever uses them is done. */
  async unload(part: VoicePart): Promise<void> {
    if (part === 'speaking') {
      await this.speaking;
      this.speech = null;
      return;
    }
    this.stopListening();
    await this.idle();
    this.hearing = null;
    this.activity = null;
  }

  /** Resolves when everything heard so far was dealt with. */
  async idle(): Promise<void> {
    await this.transcribing;
  }

  private speechEngine(folder: string): Promise<SpeechEngine> {
    if (this.speech?.folder !== folder) {
      const engine = this.engines.speech(folder);
      this.speech = { folder, engine };
      // A failed start is tried again next time.
      engine.catch(() => (this.speech = null));
    }
    return this.speech.engine;
  }

  private hearingEngine(folder: string): Promise<HearingEngine> {
    if (this.hearing?.folder !== folder) {
      const engine = this.engines.hearing(folder);
      this.hearing = { folder, engine };
      engine.catch(() => (this.hearing = null));
    }
    return this.hearing.engine;
  }
}
