import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import type { TaughtLanguage } from '@shared/languages';
import en from './locales/en.json';

/** One file for each other language, loaded when it is needed. */
const others = import.meta.glob<{ default: typeof en }>([
  './locales/??.json',
  '!./locales/en.json',
]);

export const startI18n = () =>
  i18next.use(initReactI18next).init({
    lng: 'en',
    fallbackLng: 'en',
    resources: { en: { translation: en } },
    interpolation: { escapeValue: false },
    returnEmptyString: true,
  });

/** Shows the interface in this language, or leaves it as it is when its file can't be read. */
export async function showIn(language: TaughtLanguage): Promise<void> {
  try {
    if (!i18next.hasResourceBundle(language, 'translation')) {
      const texts = await others[`./locales/${language}.json`]!();
      i18next.addResourceBundle(language, 'translation', texts.default);
    }
    await i18next.changeLanguage(language);
    document.documentElement.lang = language;
    document.documentElement.dir = i18next.dir(language);
  } catch {
    console.error(`Could not load the texts in ${language}`);
  }
}
