import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

interface Harmony {
  app: ElectronApplication;
  page: Page;
  problems: string[];
}

/** Quits the way a user does, so the worker stops and the database closes. */
async function quit(app: ElectronApplication): Promise<void> {
  const child = app.process();
  if (child.exitCode !== null || child.signalCode !== null) return;
  const ended = new Promise((done) => child.once('exit', done));
  void app.evaluate(({ app: harmony }) => void setTimeout(() => harmony.quit(), 0)).catch(() => {});
  const late = setTimeout(() => child.kill('SIGKILL'), 15_000);
  await ended;
  clearTimeout(late);
  expect(child.exitCode).toBe(0);
}

/** Every launch in one test shares the same user data folder. */
const test = base.extend<{
  userData: string;
  launch: () => Promise<Harmony>;
  harmony: Harmony;
}>({
  // eslint-disable-next-line no-empty-pattern
  userData: async ({}, use) => {
    const folder = mkdtempSync(join(tmpdir(), 'harmony e2e '));
    await use(folder);
    rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  },
  launch: async ({ userData }, use) => {
    const running = new Set<ElectronApplication>();
    await use(async () => {
      const app = await _electron.launch({
        args: [
          '.',
          `--user-data-dir=${userData}`,
          // Keeps tests away from the developer's real keychain.
          '--use-mock-keychain',
          // Linux CI has no graphics card, and root (containers) can't use Chromium's sandbox.
          ...(process.platform === 'linux' ? ['--use-angle=swiftshader'] : []),
          ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []),
        ],
      });
      running.add(app);
      app.once('close', () => running.delete(app));
      const page = await app.firstWindow();
      const problems: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'error') problems.push(message.text());
      });
      page.on('pageerror', (error) => problems.push(error.message));
      return { app, page, problems };
    });
    for (const app of running) await quit(app);
  },
  harmony: async ({ launch }, use) => use(await launch()),
});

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

const status = (page: Page) => page.evaluate(() => window.api.app.status());

test('starts the worker, and starts it again after a crash', async ({ harmony: { app, page } }) => {
  await expect.poll(async () => (await status(page)).worker.state).toBe('running');
  await app.evaluate(({ app: harmony }) => {
    const worker = harmony.getAppMetrics().find(({ name }) => name === 'Harmony worker');
    process.kill(worker!.pid, 'SIGKILL');
  });
  await expect
    .poll(async () => (await status(page)).worker)
    .toEqual({ state: 'running', restarts: 1 });
});

test('keeps what it saves after a restart, encrypted', async ({ launch, userData }) => {
  const first = await launch();
  await first.page.evaluate(() => window.api.settings.set({ learning_language: 'ja' }));
  const { encrypted } = await status(first.page);
  // Linux without a keyring can't protect a key.
  if (process.platform !== 'linux') expect(encrypted).toBe(true);
  await quit(first.app);
  const start = readFileSync(join(userData, 'harmony.db')).subarray(0, 15).toString('latin1');
  expect(start === 'SQLite format 3').toBe(!encrypted);

  const second = await launch();
  expect(await second.page.evaluate(() => window.api.settings.get())).toEqual({
    known_language: null,
    learning_language: 'ja',
  });
});

test('quits without a complaint while the page is still loading', async ({ launch }) => {
  // The page is only slow enough some of the time, so try more than once.
  for (let i = 0; i < 4; i++) await quit((await launch()).app);
});

test('says so when the saved lessons cannot be opened, and leaves the file', async ({
  launch,
  userData,
}) => {
  const file = join(userData, 'harmony.db');
  writeFileSync(file, 'not a database '.repeat(400));
  const before = readFileSync(file);
  const { page } = await launch();
  await expect(page.getByRole('alert')).toContainText('Nothing was deleted');
  expect(readFileSync(file).equals(before)).toBe(true);
});
