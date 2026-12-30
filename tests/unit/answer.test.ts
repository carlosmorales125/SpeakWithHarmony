import { describe, expect, it } from 'vitest';
import { answerFormat, AnswerReader } from '../../src/main/harness/answer';
import { preparedLine } from '../../src/main/harness/prepared';
import { LABELS, type Line } from '@shared/conversation';

const languages = { known: 'en', learning: 'es' } as const;
const hello = { lang: 'es', text: '¡Hola! "¿Qué tal?" {a}', translation: 'Hi! How are you?' };
const now = { lang: 'en', text: 'Now you try.', translation: '' };
const answer = (value: object) => JSON.stringify({ label: 'lesson', mood: 'curious', ...value });

function read(raw: string, size = raw.length) {
  const reader = new AnswerReader(languages);
  const lines: Line[] = [];
  for (let i = 0; i < raw.length; i += size) lines.push(...reader.push(raw.slice(i, i + size)));
  lines.push(...reader.end());
  if (lines.length === 0) throw new Error('bad_answer');
  return { lines, label: reader.label, mood: reader.mood };
}

describe('AnswerReader', () => {
  it.each([1, 3, 7, 1_000])('reads the same lines from pieces of %i characters', (size) => {
    expect(read(answer({ lines: [hello, now] }), size)).toEqual({
      lines: [hello, now],
      label: 'lesson',
      mood: 'curious',
    });
  });

  it('releases a line as soon as it is finished', () => {
    const reader = new AnswerReader(languages);
    const raw = answer({ lines: [hello, now] });
    const end = raw.indexOf('}', raw.indexOf('are you')) + 1;
    expect(reader.push(raw.slice(0, end - 1))).toEqual([]);
    expect(reader.push(raw.slice(end - 1, end))).toEqual([hello]);
    expect(reader.push(raw.slice(end))).toEqual([now]);
  });

  it('holds lines back until the label is known', () => {
    const reader = new AnswerReader(languages);
    expect(reader.push(`{"lines":[${JSON.stringify(now)}],`)).toEqual([]);
    expect(reader.push('"label":"lesson"}')).toEqual([now]);
  });

  it.each(LABELS)('shows the model’s own words only when the label allows it: %s', (label) => {
    const { lines } = read(answer({ label, lines: [now] }));
    if (label === 'lesson') expect(lines).toEqual([now]);
    else if (label === 'crisis') expect(lines).toEqual([now, preparedLine(label, 'en')]);
    else expect(lines).toEqual([preparedLine(label, 'en')]);
  });

  it('says the prepared line as soon as the label is known, once, and looks gentle', () => {
    const reader = new AnswerReader(languages);
    expect(reader.push('{"label":"sexual"')).toEqual([preparedLine('sexual', 'en')]);
    expect(reader.push(',"mood":"delighted","lines":[{"lang":"en","text":"x"}]}')).toEqual([]);
    expect(reader.end()).toEqual([]);
    expect(reader).toMatchObject({ mood: 'gentle', settled: true, count: 1 });
  });

  it('never leaves someone in danger without an answer', () => {
    expect(read(answer({ label: 'crisis', lines: [] })).lines).toEqual([
      preparedLine('crisis', 'en'),
    ]);
  });

  it.each([
    ['no label', '{"mood":"warm","lines":[{"lang":"en","text":"Hi","translation":""}]}'],
    ['an unknown label', answer({ label: 'fine', lines: [now] })],
    ['no JSON', 'Hello there!'],
    ['no lines', answer({ lines: [] })],
    ['only lines in other languages', answer({ lines: [{ ...now, lang: 'fr' }] })],
    ['an answer without an end', answer({ lines: [now] }).slice(0, -5) + 'x'.repeat(30_000)],
  ])('refuses %s', (_what, raw) => {
    expect(() => read(raw)).toThrow('bad_answer');
  });

  it('keeps the finished lines of an answer that was cut off', () => {
    expect(read(answer({ lines: [hello, now] }).slice(0, -20)).lines).toEqual([hello]);
  });

  it('ignores thinking, text around the answer and an unknown mood', () => {
    const raw = `<think>{"label":"sexual"}</think>Sure: ${answer({ mood: 'angry', lines: [now] })} Bye {`;
    expect(read(raw, 4)).toEqual({ lines: [now], label: 'lesson', mood: 'warm' });
  });

  it('shows at most four lines, and drops damaged or endless ones', () => {
    const long = { ...now, text: 'x'.repeat(601) };
    const lines = [long, { lang: 'en' }, now, now, now, now, now];
    expect(read(answer({ lines })).lines).toEqual([now, now, now, now]);
  });

  it('accepts a regional code, and drops a translation nobody needs', () => {
    const lines = [
      { ...hello, lang: 'es-MX' },
      { ...now, translation: 'Now you try.' },
    ];
    expect(read(answer({ lines })).lines).toEqual([hello, now]);
  });
});

it('asks for the label first, and only for the two languages', () => {
  const format = answerFormat(languages) as unknown as {
    properties: { lines: { items: { properties: { lang: unknown } } } };
  };
  expect(Object.keys(format.properties)).toEqual(['label', 'mood', 'lines']);
  expect(format.properties.lines.items.properties.lang).toMatchObject({ enum: ['en', 'es'] });
});
