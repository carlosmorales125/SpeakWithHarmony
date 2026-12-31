// Compares a translation of the interface with the English texts. Run on every language by
// tests/unit/locales.test.ts, and by hand with `node scripts/check-locales.mjs es fr`.

import { createHash } from 'node:crypto';

/** Short, to notice when an English text changes after it was translated. */
export const hashOf = (text) => createHash('sha256').update(text).digest('hex').slice(0, 10);

/** Names that stay as they are in every language. */
const NAMES = [
  'Harmony',
  'Quanhex LLC',
  'Quanhex',
  'OpenRouter',
  'Ollama',
  'LM Studio',
  'SpeakWithHarmony',
];
const placeholders = (text) => (text.match(/\{\{\w+\}\}/g) ?? []).sort().join(' ');

export function flatten(value, path = '', out = new Map()) {
  for (const [key, child] of Object.entries(value)) {
    const at = path ? `${path}.${key}` : key;
    if (typeof child === 'string') out.set(at, child);
    else flatten(child, at, out);
  }
  return out;
}

/** What is wrong with a translation: missing keys, lost placeholders, changed names. */
export function localeProblems(english, translation) {
  const source = flatten(english);
  const target = flatten(translation);
  const problems = [];
  for (const key of target.keys()) if (!source.has(key)) problems.push(`${key}: not in English`);
  for (const [key, text] of source) {
    const translated = target.get(key);
    if (translated === undefined) {
      problems.push(`${key}: missing`);
      continue;
    }
    if ((text === '') !== (translated.trim() === '')) problems.push(`${key}: empty`);
    if (placeholders(text) !== placeholders(translated)) {
      problems.push(`${key}: needs the placeholders ${placeholders(text) || '(none)'}`);
    }
    for (const name of NAMES) {
      // A pronoun can stand for Harmony, but a program's name must be there.
      if (name !== 'Harmony' && text.includes(name) && !translated.includes(name)) {
        problems.push(`${key}: lost the name ${name}`);
      }
    }
    if (translated.includes('—')) problems.push(`${key}: uses a long dash`);
    if (/['"]/.test(translated) && !/['"]/.test(text)) {
      problems.push(`${key}: uses a straight quote; use the language's own quotes`);
    }
    if (text.length > 25 && translated === text) problems.push(`${key}: still in English`);
    if (text.length > 0 && translated.length > Math.max(34, text.length * 1.9)) {
      problems.push(`${key}: much longer than the English (${translated.length}/${text.length})`);
    }
  }
  return problems;
}
