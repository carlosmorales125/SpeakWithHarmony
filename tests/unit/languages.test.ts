import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { lineSchema } from '@shared/conversation';
import { firstTaught, TAUGHT_LANGUAGES } from '@shared/languages';
import greetings from '../../src/main/services/greetings.json';
import { greeting } from '../../src/main/services/greetings';
import questions from '../../src/renderer/src/locales/questions.json';

it('matches the 31 languages in docs/languages.md', () => {
  const doc = readFileSync('docs/languages.md', 'utf8');
  const listed = [...doc.matchAll(/\| ([a-z]{2}) (?=\|)/g)].map((match) => match[1]);
  expect(TAUGHT_LANGUAGES).toHaveLength(31);
  expect([...TAUGHT_LANGUAGES].sort()).toEqual(listed.sort());
});

it('has the two questions and a greeting in all of them', () => {
  for (const texts of [questions, greetings]) {
    expect(Object.keys(texts).sort()).toEqual([...TAUGHT_LANGUAGES].sort());
  }
  for (const learning of TAUGHT_LANGUAGES) {
    const known = learning === 'en' ? 'es' : 'en';
    for (const line of greeting({ known, learning })) lineSchema.parse(line);
    expect(Object.values(questions[learning]).every((text) => /[?？;؟]$/.test(text))).toBe(true);
  }
});

it('finds the computer’s language among them', () => {
  expect(firstTaught(['zh-Hans-CN', 'pt-BR', 'en-US'])).toBe('pt');
  expect(firstTaught(['zh', 'nb_NO'])).toBeNull();
});
