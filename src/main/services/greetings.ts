import type { Line } from '@shared/conversation';
import type { TaughtLanguage } from '@shared/languages';
import texts from './greetings.json';
import type { LanguagePair } from './lesson-store';

type Text = 'hello' | 'name' | 'welcome' | 'again' | 'recall' | 'today';

/** Her name and question in every language, and a welcome. Prewritten, so they cost no request. */
const TEXTS: Record<TaughtLanguage, Record<Text, string>> = texts;

/** A phrase to learn, translated by the same phrase in the other language. */
const phraseIn =
  ({ known, learning }: LanguagePair) =>
  (key: Text): Line => ({
    ...{ lang: learning, text: TEXTS[learning][key], translation: TEXTS[known][key] },
  });

/** How the first lesson starts. */
export function greeting({ known, learning }: LanguagePair): Line[] {
  const phrase = phraseIn({ known, learning });
  return [
    phrase('hello'),
    { lang: known, text: TEXTS[known].welcome, translation: '' },
    phrase('name'),
  ];
}

/** How later lessons start: with something from an earlier one, when there is something. */
export function welcomeBack(pair: LanguagePair, recall: { meaning: string } | null): Line[] {
  const phrase = phraseIn(pair);
  if (!recall) return [phrase('again'), phrase('today')];
  const { known } = pair;
  const text = TEXTS[known].recall.replace('{{meaning}}', () => recall.meaning);
  return [phrase('again'), { lang: known, text, translation: '' }];
}
