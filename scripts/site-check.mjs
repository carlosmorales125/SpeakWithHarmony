// `pnpm site:check`: builds the site with a test release and a stand-in email API, looks for
// secrets in it and runs its browser tests (tests/site). `pnpm site:build` builds the real one.
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import process from 'node:process';

const env = {
  ...process.env,
  SITE_RELEASES_FILE: resolve('tests/fixtures/site-releases.json'),
  SITE_EMAIL_API: 'http://127.0.0.1:4329/test-email',
  // Cloudflare's test key. The tests stand in for Turnstile's script.
  SITE_TURNSTILE_SITE_KEY: '1x00000000000000000000AA',
};
const run = (command, ...args) => {
  const shell = process.platform === 'win32';
  const { status } = spawnSync(command, args, { stdio: 'inherit', env, shell });
  if (status !== 0) process.exit(status ?? 1);
};
run('node', 'scripts/site.mjs', 'build');
run('node', 'scripts/secrets-check.mjs', 'site/dist');
run('npx', 'playwright', 'test', '--config', 'playwright.site.config.ts', ...process.argv.slice(2));
