import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TAUGHT_LANGUAGES } from '@shared/languages';
import { callbackPage } from '../../src/main/services/callback-page';
import { flatten, hashOf, localeProblems } from '../../scripts/lib/check-locales.mjs';
import { microphoneTexts } from '../../scripts/lib/mac-texts.mjs';

const FOLDER = 'src/renderer/src/locales';
const read = (name: string) =>
  JSON.parse(readFileSync(`${FOLDER}/${name}.json`, 'utf8')) as Record<string, string>;
const english = read('en');

describe('the interface', () => {
  it.each(TAUGHT_LANGUAGES.filter((code) => code !== 'en'))('is complete in %s', (code) => {
    expect(existsSync(`${FOLDER}/${code}.json`)).toBe(true);
    expect(localeProblems(english, read(code))).toEqual([]);
  });

  it('was translated from the English it has now', () => {
    // After updating every translation of a changed text, run `node scripts/hash-locales.mjs`.
    const now = Object.fromEntries([...flatten(english)].map(([key, text]) => [key, hashOf(text)]));
    expect(read('translated-from')).toEqual(now);
  });

  it('notices what goes wrong in a translation', () => {
    const source = { a: 'Use {{name}}', b: 'Sign in to OpenRouter', c: 'Back' };
    expect(localeProblems(source, { a: 'Usar', b: 'Entrar', d: 'x' })).toEqual([
      'd: not in English',
      'a: needs the placeholders {{name}}',
      'b: lost the name OpenRouter',
      'c: missing',
    ]);
  });
});

it('speaks the learner’s language outside the window too', () => {
  expect(callbackPage('approved', 'ar')).toContain('<html lang="ar" dir="rtl">');
  expect(callbackPage('denied', 'es')).not.toContain('Harmony was not connected');
  const texts = microphoneTexts();
  expect(texts).toHaveLength(31);
  for (const [, text] of texts) expect(text).toMatch(/^NSMicrophoneUsageDescription = "[^"]+";\n$/);
});
