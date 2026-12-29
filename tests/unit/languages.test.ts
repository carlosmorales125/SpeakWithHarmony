import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { TAUGHT_LANGUAGES } from '@shared/languages';

it('matches the 31 languages in docs/languages.md', () => {
  const doc = readFileSync('docs/languages.md', 'utf8');
  const listed = [...doc.matchAll(/\| ([a-z]{2}) (?=\|)/g)].map((match) => match[1]);
  expect(TAUGHT_LANGUAGES).toHaveLength(31);
  expect([...TAUGHT_LANGUAGES].sort()).toEqual(listed.sort());
});
