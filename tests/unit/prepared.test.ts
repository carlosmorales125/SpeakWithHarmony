import { describe, expect, it } from 'vitest';
import { LABELS, lineSchema } from '@shared/conversation';
import { TAUGHT_LANGUAGES } from '@shared/languages';
import texts from '../../src/main/harness/prepared-lines.json';
import { preparedLine, type PreparedLabel } from '../../src/main/harness/prepared';

const labels = LABELS.filter((label): label is PreparedLabel => label !== 'lesson');
const SCRIPTS: Partial<Record<string, RegExp>> = {
  ar: /\p{Script=Arabic}/u,
  bg: /\p{Script=Cyrillic}/u,
  el: /\p{Script=Greek}/u,
  hi: /\p{Script=Devanagari}/u,
  ja: /\p{Script=Hiragana}/u,
  ko: /\p{Script=Hangul}/u,
  ru: /\p{Script=Cyrillic}/u,
  uk: /\p{Script=Cyrillic}/u,
};

describe('prepared lines', () => {
  it('exist for the 31 languages and nothing else', () => {
    expect(Object.keys(texts).sort()).toEqual([...TAUGHT_LANGUAGES].sort());
  });

  it.each(TAUGHT_LANGUAGES)('are complete, different and in the right script: %s', (known) => {
    const lines = labels.map((label) => preparedLine(label, known));
    for (const line of lines) {
      expect(lineSchema.parse(line)).toEqual({ lang: known, text: line.text, translation: '' });
      expect(line.text).toMatch(SCRIPTS[known] ?? /\p{Script=Latin}/u);
    }
    expect(new Set(lines.map(({ text }) => text)).size).toBe(labels.length);
  });
});
