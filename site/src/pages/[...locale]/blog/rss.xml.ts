import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import type { TaughtLanguage } from '@shared/languages';
import { translator } from '../../../i18n';
import { languagePaths, localePath } from '../../../i18n/paths';
import { postsFor } from '../../../lib/blog';

export const getStaticPaths = languagePaths;

export function GET({ props, site }: APIContext<{ code: TaughtLanguage }>) {
  const { code } = props;
  const { t } = translator(code);
  return rss({
    title: t('meta.title', { page: t('nav.blog') }),
    description: t('blog.lead'),
    site: site!,
    customData: `<language>${code}</language>`,
    items: postsFor(code).map(({ slug, title, description, date }) => ({
      ...{ title, description, pubDate: new Date(date) },
      link: localePath(code, `/blog/${slug}`),
    })),
  });
}
