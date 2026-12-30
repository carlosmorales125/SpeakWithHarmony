import { HEARING_RATE } from '@shared/voice';
import type { Engines } from './engines';

/** Stand-ins for tests of the window, which can't bring half a gigabyte of models. */
export const testEngines: Engines = {
  speech: () =>
    Promise.resolve({
      speak: ({ text }) => {
        const sampleRate = 16_000;
        const samples = Float32Array.from(
          { length: Math.min(sampleRate, 400 * text.length) },
          (_, i) => 0.05 * Math.sin(i / 8),
        );
        return Promise.resolve({ samples, sampleRate });
      },
    }),
  hearing: () => Promise.resolve({ transcribe: () => Promise.resolve('Me llamo Ana.') }),
  /** Anything louder than a whisper is speech, and the first quiet moment ends it. */
  activity: () => {
    let said: Float32Array[] = [];
    let done: Float32Array[] = [];
    return {
      accept(samples) {
        if (samples.some((sample) => Math.abs(sample) > 0.02)) said.push(samples);
        else if (said.length > 0) {
          done.push(new Float32Array(HEARING_RATE));
          said = [];
        }
      },
      segments: () => done.splice(0),
      speaking: () => said.length > 0,
      reset: () => {
        said = [];
        done = [];
      },
    };
  },
};
