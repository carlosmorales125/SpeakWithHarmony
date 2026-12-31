/**
 * Blog posts: `site/src/content/blog/<code>/<slug>.md`, English first. A translation has the same
 * slug in its language's folder. A language without one shows the English post, and says so.
 */
import { z } from 'zod';
import { TAUGHT_LANGUAGES, type TaughtLanguage } from '@shared/languages';
import { renderLegal } from '@shared/legal-text';
import { localePath } from '../i18n/paths';

const metaSchema = z.strictObject({
  title: z.string().min(1).max(60),
  description: z.string().min(1).max(155),
  date: z.iso.date(),
  author: z.string().min(1),
});
export type Post = z.infer<typeof metaSchema> & {
  slug: string;
  /** The language it is written in: English when there is no translation. */
  language: TaughtLanguage;
  /** Every language it exists in. */
  languages: TaughtLanguage[];
  /** Markdown. */
  body: string;
};

export function readPost(text: string) {
  const [whole, fields] = /^---\n([\s\S]*?)\n---\n/.exec(text.replaceAll('\r\n', '\n')) ?? [];
  if (!whole || !fields) throw new Error('A blog post needs front matter');
  const values = fields.split('\n').map((line) => {
    const [, name = '', value = ''] = /^(\w+): *(.*)$/.exec(line) ?? [];
    return [name, value.replace(/^'(.*)'$/, '$1')];
  });
  const body = text.replaceAll('\r\n', '\n').slice(whole.length).trim();
  return { ...metaSchema.parse(Object.fromEntries(values)), body };
}

const files = import.meta.glob<string>('../content/blog/*/*.md', {
  eager: true,
  query: '?raw',
  import: 'default',
});
const fileOf = (code: string, slug: string) => files[`../content/blog/${code}/${slug}.md`];

/** Every post as a reader of this language sees it, the newest first. */
export function postsFor(code: TaughtLanguage): Post[] {
  const slugs = Object.keys(files).flatMap((path) => /\/en\/(.+)\.md$/.exec(path)?.[1] ?? []);
  return slugs
    .map((slug): Post => {
      const own = fileOf(code, slug);
      return {
        ...readPost(own ?? fileOf('en', slug)!),
        ...{ slug, language: own ? code : 'en' },
        languages: TAUGHT_LANGUAGES.filter((one) => fileOf(one, slug)),
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** Markdown as HTML. A link such as `/download` goes to that page in the reader's language. */
export const render = (markdown: string, code: TaughtLanguage) =>
  renderLegal(
    markdown.replace(/\]\((\/[^)\s]*)\)/g, (_link, path: string) => `](${localePath(code, path)})`),
  );
