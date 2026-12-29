import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import {
  _electron,
  expect,
  test as base,
  type ElectronApplication,
  type Page,
} from '@playwright/test';

const test = base.extend<{ harmony: { app: ElectronApplication; page: Page; problems: string[] } }>(
  {
    // eslint-disable-next-line no-empty-pattern
    harmony: async ({}, use) => {
      const userData = mkdtempSync(join(tmpdir(), 'harmony-'));
      const app = await _electron.launch({
        args: [
          '.',
          `--user-data-dir=${userData}`,
          // Linux CI has no graphics card, and root (containers) can't use Chromium's sandbox.
          ...(process.platform === 'linux' ? ['--use-angle=swiftshader'] : []),
          ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []),
        ],
      });
      const page = await app.firstWindow();
      const problems: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'error') problems.push(message.text());
      });
      page.on('pageerror', (error) => problems.push(error.message));
      await use({ app, page, problems });
      await app.close();
      rmSync(userData, { recursive: true, force: true, maxRetries: 5 });
    },
  },
);

const mouth = async (page: Page) => {
  const box = (await page.getByTestId('face').boundingBox())!;
  // Her mouth and chin, in the middle of the lower half of the picture.
  return page.screenshot({
    clip: {
      x: box.x + box.width * 0.4,
      y: box.y + box.height * 0.62,
      width: box.width * 0.2,
      height: box.height * 0.12,
    },
  });
};

test('shows Harmony, alive, with nothing broken', async ({ harmony: { page, problems } }) => {
  await expect(page.getByTestId('face')).toHaveAttribute('data-awake', 'true');
  await expect(page.getByRole('heading', { name: 'Harmony' })).toBeVisible();
  const before = await page.getByTestId('face').screenshot();
  await page.waitForTimeout(700);
  expect(before.equals(await page.getByTestId('face').screenshot())).toBe(false);
  expect(problems).toEqual([]);
});

test('moves her lips when she says hello', async ({ harmony: { page } }) => {
  await expect(page.getByTestId('face')).toHaveAttribute('data-awake', 'true');
  await page.getByRole('button', { name: 'Say hello' }).click();
  await expect(page.getByText('Hello! My name is Harmony.')).toBeVisible();
  const seen = new Set<string>();
  for (let i = 0; i < 5; i++) seen.add((await mouth(page)).toString('base64'));
  expect(seen.size).toBeGreaterThan(2);
});

test('is accessible', async ({ harmony: { page } }) => {
  await expect(page.getByTestId('face')).toHaveAttribute('data-awake', 'true');
  const { violations } = await new AxeBuilder({ page }).setLegacyMode().analyze();
  expect(violations.map((violation) => violation.id)).toEqual([]);
});

test('keeps the page away from Node and the outside', async ({ harmony: { app, page } }) => {
  const reach = await page.evaluate(async () => ({
    require: typeof (globalThis as Record<string, unknown>).require,
    popup: window.open('https://example.com'),
    fetch: await fetch('https://example.com').then(
      () => 'reached',
      () => 'blocked',
    ),
  }));
  expect(reach).toEqual({ require: 'undefined', popup: null, fetch: 'blocked' });
  await page.evaluate(() => location.assign('https://example.com'));
  await page.waitForTimeout(300);
  expect(page.url()).toBe('app://harmony/index.html');
  expect(app.windows()).toHaveLength(1);
});
