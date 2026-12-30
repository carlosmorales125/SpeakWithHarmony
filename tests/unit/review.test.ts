import { describe, expect, it } from 'vitest';
import { MIN_CONTEXT } from '@shared/models';
import type { ReviewInput } from '@shared/teaching';
import { gatherReview, readReview } from '../../src/main/harness/graphs/review';

const request: Omit<ReviewInput, 'reviewId' | 'target'> = {
  ...{ knownLanguage: 'en', learningLanguage: 'es' },
  turns: [
    {
      learnerText: 'How do I say good night?',
      spoken: false,
      lines: [
        { lang: 'en', text: 'Easy! Say it like this.', translation: '' },
        { lang: 'es', text: '¡Buenas noches!', translation: 'Good night!' },
      ],
    },
    {
      learnerText: 'Yo soy hambre',
      spoken: true,
      lines: [{ lang: 'en', text: 'Almost: we say "tengo hambre".', translation: '' }],
    },
  ],
  items: [{ text: 'gracias', meaning: 'thank you' }],
};
const read = (value: unknown) => readReview(JSON.stringify(value), request);
const answer = (changes = {}) => ({
  ...{ items: [], checks: [], understanding: 'A1', production: 'unknown' },
  ...changes,
});

describe('readReview', () => {
  it('keeps what was really said, and where', () => {
    const items = [
      { n: 0, text: 'Buenas noches', meaning: 'good night' },
      { n: 0, text: 'tengo hambre', meaning: 'I am hungry' },
      { n: 1, text: 'el elefante', meaning: 'the elephant' },
      { n: 1, text: 'Yo soy hambre', meaning: 'I am hungry' },
      { n: 0, text: '¡buenas noches!', meaning: 'good night' },
      { n: 0, text: '', meaning: 'nothing' },
      { text: 'gracias' },
    ];
    expect(read(answer({ items })).items).toEqual([
      { text: 'Buenas noches', meaning: 'good night', turn: 0 },
      { text: 'tengo hambre', meaning: 'I am hungry', turn: 1 },
    ]);
  });

  it('sees for itself who said an item first', () => {
    const turn = (learnerText: string, text: string) => ({
      ...{ learnerText, spoken: false },
      lines: [{ lang: 'es' as const, text, translation: '' }],
    });
    const result = (turns: ReviewInput['turns'], opinion?: string) =>
      readReview(
        JSON.stringify(answer({ checks: opinion ? [{ item: 0, result: opinion }] : [] })),
        { ...request, turns },
      ).checks[0]?.result;
    expect(result([turn('¡Gracias!', 'Sí, gracias')], 'missed')).toBe('alone');
    expect(result([turn('No sé', 'Gracias'), turn('gracias', 'Bien')], 'alone')).toBe('helped');
    expect(result([turn('Grasia', 'Gracias')], 'helped')).toBe('helped');
    expect(result([turn('No sé', 'Gracias')], 'missed')).toBe('missed');
    expect(result([turn('No sé', 'Gracias')])).toBeUndefined();
    expect(result([turn('Hola', 'Hola')], 'alone')).toBeUndefined();
  });

  it('reads levels, and no level when there is none', () => {
    expect(read(answer())).toMatchObject({ understanding: 'A1', production: null });
  });

  it('finds the answer after thinking, and refuses anything else', () => {
    const raw = `<think>{ hm }</think>\n${JSON.stringify(answer())}`;
    expect(readReview(raw, request).understanding).toBe('A1');
    expect(() => readReview('no json', request)).toThrow('bad_answer');
    expect(() => readReview('{"items":3}', request)).toThrow('bad_answer');
  });
});

describe('gatherReview', () => {
  it('passes the lesson as data, not as instructions', () => {
    const [system, user] = gatherReview(request, null);
    expect(system!.text).toContain('is learning Spanish');
    expect(system!.text).not.toContain('Yo soy hambre');
    expect(JSON.parse(user!.text)).toEqual({
      turns: [
        {
          n: 0,
          learner: 'How do I say good night?',
          harmony: 'Easy! Say it like this. ¡Buenas noches!',
        },
        {
          n: 1,
          learner: 'Yo soy hambre',
          said_aloud: true,
          harmony: 'Almost: we say "tengo hambre".',
        },
      ],
      items: [{ item: 0, text: 'gracias', meaning: 'thank you' }],
    });
  });

  it('keeps the newest turns, with their own numbers, in a small model', () => {
    const long = { ...request.turns[0]!, learnerText: 'palabra '.repeat(80) };
    const turns = Array.from({ length: 40 }, () => long);
    const sent = JSON.parse(gatherReview({ ...request, turns }, MIN_CONTEXT)[1]!.text) as {
      turns: { n: number }[];
    };
    expect(sent.turns.length).toBeGreaterThan(5);
    expect(sent.turns.length).toBeLessThan(40);
    expect(sent.turns.at(-1)!.n).toBe(39);
  });
});
