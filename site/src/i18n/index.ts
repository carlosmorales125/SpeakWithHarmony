import type { TaughtLanguage } from '@shared/languages';
import type english from './en.json';

type Paths<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${Prefix}${K}` : Paths<T[K], `${Prefix}${K}.`>;
}[keyof T & string];
export type Key = Paths<typeof english>;

const files = import.meta.glob<typeof english>('./*.json', { eager: true, import: 'default' });

/** The texts of one language, with `{{name}}` filled in. Astro escapes them. */
export function translator(code: TaughtLanguage) {
  const texts = files[`./${code}.json`];
  if (!texts) throw new Error(`The site has no texts in ${code}`);
  const t = (key: Key, values: Record<string, string> = {}): string => {
    let value: unknown = texts;
    for (const part of key.split('.')) value = (value as Record<string, unknown>)[part];
    if (typeof value !== 'string') throw new Error(`${code} lacks ${key}`);
    return value.replace(/\{\{(\w+)\}\}/g, (whole, name: string) => values[name] ?? whole);
  };
  const date = (value: string) =>
    new Intl.DateTimeFormat(code, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(value));
  return { code, dir: code === 'ar' ? 'rtl' : 'ltr', t, date } as const;
}
export type Translator = ReturnType<typeof translator>;
