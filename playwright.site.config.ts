import { defineConfig, devices } from '@playwright/test';

/** The website's tests. `pnpm site:check` builds the site for them first. */
export default defineConfig({
  testDir: 'tests/site',
  outputDir: 'test-results/site',
  use: { ...devices['Desktop Chrome'], baseURL: 'http://127.0.0.1:4329' },
  webServer: {
    command: 'node tests/site/serve.mjs',
    url: 'http://127.0.0.1:4329/',
    reuseExistingServer: false,
  },
});
