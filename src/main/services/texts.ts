import type { TaughtLanguage } from '@shared/languages';
import en from '../../renderer/src/locales/en.json';

/** The few texts shown outside the window, in every language the interface has. */
const all = import.meta.glob<Pick<typeof en, 'callback' | 'system'>>(
  '../../renderer/src/locales/??.json',
  { eager: true, import: 'default' },
);

export const textsIn = (language: TaughtLanguage) =>
  all[`../../renderer/src/locales/${language}.json`] ?? en;
