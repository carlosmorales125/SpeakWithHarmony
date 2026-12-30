import { TAUGHT_LANGUAGES, type TaughtLanguage } from '@shared/languages';

/** What its speakers call a language, such as Español. */
export function ownName(language: TaughtLanguage): string {
  const name = new Intl.DisplayNames(language, { type: 'language' }).of(language) ?? language;
  return name.charAt(0).toLocaleUpperCase(language) + name.slice(1);
}

/** All 31, in the order of their own names. */
export const LANGUAGES = TAUGHT_LANGUAGES.map((code) => ({ code, name: ownName(code) })).sort(
  (a, b) => a.name.localeCompare(b.name, 'en'),
);

/** What a language is called in another one, such as Spanish in English. */
export const nameIn = (inLanguage: string, language: TaughtLanguage) =>
  new Intl.DisplayNames(inLanguage, { type: 'language' }).of(language) ?? language;
