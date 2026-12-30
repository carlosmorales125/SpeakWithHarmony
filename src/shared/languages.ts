/** The 31 languages Harmony teaches: the ones her voice, Supertonic 3, can speak. */
export const TAUGHT_LANGUAGES = [
  'ar',
  'bg',
  'cs',
  'da',
  'de',
  'el',
  'en',
  'es',
  'et',
  'fi',
  'fr',
  'hi',
  'hr',
  'hu',
  'id',
  'it',
  'ja',
  'ko',
  'lt',
  'lv',
  'nl',
  'pl',
  'pt',
  'ro',
  'ru',
  'sk',
  'sl',
  'sv',
  'tr',
  'uk',
  'vi',
] as const;
export type TaughtLanguage = (typeof TAUGHT_LANGUAGES)[number];

/** The first of these language tags, such as `pt-BR`, that Harmony can teach in. */
export function firstTaught(tags: string[]): TaughtLanguage | null {
  const languages = tags.map((tag) => tag.toLowerCase().split(/[-_]/)[0]);
  const found = languages.find((language) => TAUGHT_LANGUAGES.some((one) => one === language));
  return (found as TaughtLanguage | undefined) ?? null;
}
