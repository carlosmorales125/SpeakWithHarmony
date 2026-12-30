// Without the texts, so the browser doesn't load them all.
import { TAUGHT_LANGUAGES, type TaughtLanguage } from '../../../src/shared/languages';

/**
 * A page's address in a language: English at the root, the others under their code. Pages end in
 * a slash, as Cloudflare Pages serves them.
 */
export const localePath = (code: TaughtLanguage, path = '/') =>
  `${code === 'en' ? '' : `/${code}`}${path.endsWith('/') ? path : `${path}/`}`;

/** `getStaticPaths` entries for one page in every language. */
export const languagePaths = () =>
  TAUGHT_LANGUAGES.map((code) => ({
    params: { locale: code === 'en' ? undefined : code },
    props: { code },
  }));
