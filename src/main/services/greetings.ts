import type { Line } from '@shared/conversation';
import type { TaughtLanguage } from '@shared/languages';
import texts from './greetings.json';
import type { LanguagePair } from './lesson-store';

/** Her name and question in every language, and a welcome. Prewritten, so they cost no request. */
const TEXTS: Record<TaughtLanguage, Record<'hello' | 'name' | 'welcome', string>> = texts;

/** How a new lesson starts. A phrase to learn is translated by the same phrase in the other language. */
export function greeting({ known, learning }: LanguagePair): Line[] {
  const phrase = (key: 'hello' | 'name'): Line => ({
    lang: learning,
    text: TEXTS[learning][key],
    translation: TEXTS[known][key],
  });
  return [
    phrase('hello'),
    { lang: known, text: TEXTS[known].welcome, translation: '' },
    phrase('name'),
  ];
}
