// speakwithharmony.com. Run with `pnpm site:dev`, `pnpm site:build` or `pnpm site:check`
// (scripts/site.mjs), which turn Astro's telemetry off.
import { fileURLToPath } from 'node:url';
import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';
import { TAUGHT_LANGUAGES } from '../src/shared/languages.ts';

const repo = fileURLToPath(new URL('..', import.meta.url));

export default defineConfig({
  site: 'https://speakwithharmony.com',
  trailingSlash: 'ignore',
  build: { format: 'directory', inlineStylesheets: 'never' },
  devToolbar: { enabled: false },
  integrations: [
    sitemap({
      i18n: {
        defaultLocale: 'en',
        locales: Object.fromEntries(TAUGHT_LANGUAGES.map((code) => [code, code])),
      },
      filter: (page) => !page.includes('/404'),
    }),
  ],
  vite: {
    resolve: {
      alias: {
        '@shared': fileURLToPath(new URL('../src/shared', import.meta.url)),
        '@': fileURLToPath(new URL('../src/renderer/src', import.meta.url)),
      },
    },
    // The site shares the app's face, fonts, greetings and legal texts.
    server: { fs: { allow: [repo] } },
    // No inline scripts, so the site's Content-Security-Policy needs no exceptions.
    build: { assetsInlineLimit: 0 },
  },
});
