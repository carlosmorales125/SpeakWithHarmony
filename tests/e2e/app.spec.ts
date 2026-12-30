import type { ChildProcess } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
import { startModelServer } from '../fixtures/local-server';
import { GOOD_KEY, startOpenRouterStub } from '../fixtures/openrouter-server';

interface Harmony {
  app: ElectronApplication;
  page: Page;
  problems: string[];
}

/** Kept from the start: Playwright forgets the process as soon as it ends. */
const processes = new WeakMap<ElectronApplication, ChildProcess>();

/** Quits the way a user does, so the worker stops and the database closes. */
async function quit(app: ElectronApplication): Promise<void> {
  const child = processes.get(app)!;
  if (child.exitCode !== null || child.signalCode !== null) return;
  const ended = new Promise((done) => child.once('exit', done));
  void app.evaluate(({ app: harmony }) => void setTimeout(() => harmony.quit(), 0)).catch(() => {});
  const late = setTimeout(() => child.kill('SIGKILL'), 15_000);
  await ended;
  clearTimeout(late);
  expect(child.exitCode).toBe(0);
}

/** Nothing listens here, so a test never reaches the real OpenRouter or the developer's own AI. */
const NO_SERVERS = {
  HARMONY_OPENROUTER_URL: 'http://127.0.0.1:9',
  HARMONY_OLLAMA_URL: 'http://127.0.0.1:9',
  HARMONY_LMSTUDIO_URL: 'http://127.0.0.1:9',
};
const inherited = () =>
  Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] => entry[1] !== undefined,
    ),
  );

/** Every launch in one test shares the same user data folder. */
const test = base.extend<{
  userData: string;
  launch: (servers?: Record<string, string>) => Promise<Harmony>;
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
    await use(async (servers) => {
      const app = await _electron.launch({
        env: { ...inherited(), ...NO_SERVERS, ...servers },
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
      processes.set(app, app.process());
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
  expect(await second.page.evaluate(() => window.api.settings.get())).toMatchObject({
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

const axe = async (page: Page) =>
  (await new AxeBuilder({ page }).setLegacyMode().analyze()).violations.map(({ id }) => id);

test('signs in to OpenRouter, keeps the key, and lets go of it', async ({ launch, userData }) => {
  const stub = await startOpenRouterStub();
  try {
    const servers = { HARMONY_OPENROUTER_URL: stub.url };
    const first = await launch(servers);
    // Stands in for the browser: remembers the page instead of opening it.
    await first.app.evaluate(({ shell }) => {
      shell.openExternal = (url) => {
        (globalThis as { opened?: string }).opened = url;
        return Promise.resolve();
      };
    });
    await first.page.getByRole('button', { name: 'Connect an AI' }).click();
    await first.page.getByRole('button', { name: 'Sign in to OpenRouter' }).click();
    await expect(first.page.getByText('Finish signing in in your browser.')).toBeVisible();
    const opened = () => first.app.evaluate(() => (globalThis as { opened?: string }).opened);
    await expect.poll(opened).toContain('/auth?');
    expect(await stub.approve((await opened())!)).toContain('Harmony is connected');

    await expect(first.page.getByText('key ending in beef')).toBeVisible();
    await expect(first.page.getByText('47 of 50 free replies left today.')).toBeVisible();
    await expect(first.page.getByText('Using Z.ai: GLM 5.3 (free)')).toBeVisible();
    await expect(first.page.getByText('sent over the internet')).toBeVisible();
    expect(await axe(first.page)).toEqual([]);
    expect(await first.page.content()).not.toContain(GOOD_KEY);
    const { saved } = await first.page.evaluate(() => window.api.openRouter.status());
    await quit(first.app);
    // Without a keyring, as in Linux CI, a key is saved only when the person asks for it.
    const file = join(userData, 'secrets.bin');
    expect(existsSync(file)).toBe(saved);
    if (saved) expect(readFileSync(file).includes(GOOD_KEY)).toBe(false);

    const { page } = await launch(servers);
    if (!saved) {
      await expect(page.getByRole('button', { name: 'Connect an AI' })).toBeVisible();
      return;
    }
    await page.getByRole('button', { name: 'AI settings' }).click();
    await page.getByRole('button', { name: 'Disconnect' }).click();
    await expect(page.getByText('No AI is connected yet.')).toBeVisible();
  } finally {
    await stub.close();
  }
});

test('finds Ollama, uses a model that fits, and lets the person pick', async ({ launch }) => {
  const server = await startModelServer();
  try {
    const servers = { HARMONY_OLLAMA_URL: server.url };
    const { page, problems } = await launch(servers);
    await page.getByRole('button', { name: 'Connect an AI' }).click();
    await page.getByRole('button', { name: 'Use Ollama' }).click();
    await expect(page.getByText('Using llama3.2')).toBeVisible();
    await expect(page.getByText('stays on this computer')).toBeVisible();
    await page.getByRole('radio', { name: /^huge/ }).check();
    await expect(page.getByText('Using huge')).toBeVisible();
    expect(await page.evaluate(() => window.api.settings.get())).toMatchObject({
      model: { provider: 'local', model: 'huge:latest' },
    });
    expect(await axe(page)).toEqual([]);
    expect(problems).toEqual([]);
  } finally {
    await server.close();
  }
});

test('connects LM Studio by address, and says what is wrong with a bad one', async ({
  harmony: { page },
}) => {
  const server = await startModelServer();
  server.state.speaks.ollama = false;
  try {
    await page.getByRole('button', { name: 'Connect an AI' }).click();
    await page.getByLabel('Program').selectOption('lmstudio');
    await page.getByLabel('Address').fill('http://ai.example.com');
    await page.getByRole('button', { name: 'Connect', exact: true }).click();
    await expect(page.getByRole('alert')).toContainText('https');
    await page.getByLabel('Address').fill(server.url);
    await page.getByRole('button', { name: 'Connect', exact: true }).click();
    await expect(page.getByText('Connected.')).toBeVisible();
    await expect(page.getByRole('radio', { name: /Gemma 4 26B A4B/ })).toBeEnabled();
  } finally {
    await server.close();
  }
});

const reply = (text: string) =>
  JSON.stringify({
    label: 'lesson',
    mood: 'delighted',
    lines: [
      { lang: 'es', text, translation: 'A translation' },
      { lang: 'en', text: 'Now you try.', translation: '' },
    ],
  });

/** Sends a message and waits for the whole answer, as the chat will. */
const say = (page: Page, text: string) =>
  page.evaluate(
    (message) =>
      new Promise<unknown>((resolve, reject) => {
        const { conversation } = window.api;
        const off = conversation.onTurn((turn) => {
          if (turn.answering) return;
          off();
          resolve(turn);
        });
        conversation.send(message).catch(reject);
      }),
    text,
  );

for (const kind of ['openrouter', 'ollama', 'lmstudio'] as const) {
  test(`holds a lesson through ${kind}, and continues it after a restart`, async ({ launch }) => {
    const server = await startModelServer();
    const openRouter = await startOpenRouterStub(server.url);
    server.state.answers = [reply('¡Hola!'), reply('¡Muy bien!')];
    if (kind === 'lmstudio') server.state.speaks.ollama = false;
    const servers = { HARMONY_OPENROUTER_URL: openRouter.url };
    try {
      const first = await launch(servers);
      await first.page.evaluate(
        async ({ kind, address, key }) => {
          const { settings, models, openRouter } = window.api;
          await settings.set({ known_language: 'en', learning_language: 'es' });
          if (kind === 'openrouter') await openRouter.saveKey({ key, remember: true });
          else await models.setLocalServer({ kind, address });
          // Too big for most computers, so Harmony never picks it herself.
          const model = 'google/gemma-4-26b-a4b';
          if (kind === 'lmstudio') await settings.set({ model: { provider: 'local', model } });
        },
        { kind, address: server.url, key: GOOD_KEY },
      );
      expect(await say(first.page, 'Hi')).toMatchObject({
        label: 'lesson',
        mood: 'delighted',
        problem: null,
        lines: [{ lang: 'es', text: '¡Hola!' }, { lang: 'en' }],
      });
      await quit(first.app);

      const { page } = await launch(servers);
      const lesson = await page.evaluate(() => window.api.conversation.open());
      expect(lesson!.turns).toMatchObject([{ learnerText: 'Hi', answering: false }]);
      expect(await say(page, 'Hola')).toMatchObject({ lines: [{ text: '¡Muy bien!' }, {}] });
      expect(JSON.stringify(server.chats[1]!.body.messages)).toContain('¡Hola!');
      expect(server.chats).toHaveLength(2);
    } finally {
      await Promise.all([server.close(), openRouter.close()]);
    }
  });
}
