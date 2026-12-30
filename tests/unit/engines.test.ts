import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HEARING_RATE } from '@shared/voice';
import { sherpaEngines } from '../../src/worker/voice/engines';

/** The real models, where they are (`resources/voice` isn't in the repository). */
const folder = resolve('resources/voice');

/** Good enough for a test: takes the nearest sample. */
const to16k = (samples: Float32Array, rate: number) =>
  Float32Array.from(
    { length: Math.floor((samples.length * HEARING_RATE) / rate) },
    (_, i) => samples[Math.floor((i * rate) / HEARING_RATE)]!,
  );

describe.skipIf(!existsSync(resolve(folder, 'tts-supertonic-3')))('the real models', () => {
  it('hears whole sentences, in either language', { timeout: 60_000 }, async () => {
    const speech = await sherpaEngines.speech(folder);
    const hearing = await sherpaEngines.hearing(folder);
    const activity = sherpaEngines.activity(folder);
    for (const [lang, text, word] of [
      ['es', 'Me llamo Ana y vivo en Madrid.', 'Madrid'],
      ['en', 'How do I say good night?', /good ?night/],
      ['en', 'How do I say good night?', /good ?night/],
      ['sv', 'Jag heter Anna och bor i Stockholm.', 'Stockholm'],
    ] as const) {
      const { samples, sampleRate } = await speech.speak({ text, lang, speaker: 0, slow: false });
      activity.reset();
      activity.accept(to16k(samples, sampleRate));
      activity.accept(new Float32Array(HEARING_RATE * 2));
      const [segment] = activity.segments();
      // The detector alone gives about 0.3 seconds less than was said.
      const said = samples.findLastIndex((sample) => Math.abs(sample) > 0.01) / sampleRate;
      expect(segment!.length / HEARING_RATE).toBeGreaterThan(said);
      const heard = await hearing.transcribe(segment!, ['en', lang === 'en' ? 'es' : lang]);
      expect(heard).toMatch(word);
    }
  });
});
