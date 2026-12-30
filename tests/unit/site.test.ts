import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TAUGHT_LANGUAGES } from '@shared/languages';
import { localeProblems } from '../../scripts/lib/check-locales.mjs';
import { readReleases, requireDownload } from '../../site/src/lib/releases';
import { languageFromHeader, onRequest } from '../../site/functions/index';

const read = (code: string) =>
  JSON.parse(readFileSync(`site/src/i18n/${code}.json`, 'utf8')) as Record<string, string>;

describe('the website', () => {
  it.each(TAUGHT_LANGUAGES.filter((code) => code !== 'en'))('is complete in %s', (code) => {
    expect(localeProblems(read('en'), read(code))).toEqual([]);
  });

  it('goes online only once there is something to download', async () => {
    const found = await readReleases({ file: 'tests/fixtures/site-releases.json' });
    expect(requireDownload(found)).toBe(found);
    expect(() => requireDownload([])).toThrow();
    expect(() => requireDownload([{ ...found[0]!, downloads: [] }])).toThrow();
  });

  it('opens in the visitor’s language', async () => {
    expect(languageFromHeader('zh-CN,pt-BR;q=0.8,en;q=0.5')).toBe('pt');
    expect(languageFromHeader(null)).toBe('en');
    const visit = (url: string) =>
      onRequest({
        request: new Request(url, { headers: { 'accept-language': 'es-MX' } }),
        next: () => Promise.resolve(new Response('page')),
      });
    const first = await visit('https://speakwithharmony.com/');
    expect(first.headers.get('location')).toBe('/es/?from=root');
    const asked = await visit('https://speakwithharmony.com/?lang=en');
    expect(await asked.text()).toBe('page');
    // Pages doesn't add these to a Function's answer, so the function repeats them.
    const headers = readFileSync('site/public/_headers', 'utf8')
      .split('/*\n')[1]!
      .split('\n\n')[0]!;
    for (const line of headers.trim().split('\n')) {
      const [name = '', value] = line.trim().split(/: (.*)/s);
      expect(asked.headers.get(name)).toBe(value);
    }
  });
});
