import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { ChildProcess } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  truncateSync,
  writeFileSync,
} from 'node:fs';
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
import type english from '../../src/renderer/src/locales/en.json';
import { PART_MODELS, VOICE_MODELS, type VoicePart } from '../../src/shared/voice';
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
  // Stands in for the speech models.
  HARMONY_TEST_VOICE: '1',
  // Keeps macOS from asking the developer about the microphone.
  HARMONY_TEST_MICROPHONE: '1',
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
          // A microphone that beeps once a second, on machines without one too.
          '--use-fake-device-for-media-stream',
          '--mute-audio',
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

/** What a learner who accepted the legal texts has saved. */
const versionOf = (name: string) =>
  /^version: '(.*)'$/m.exec(readFileSync(`legal/${name}.md`, 'utf8'))![1]!;
const legal_accepted = { terms: versionOf('terms'), privacy: versionOf('privacy') };

async function acceptLegal(page: Page): Promise<void> {
  await page.getByRole('checkbox', { name: /at least 16 years old/ }).check();
  await page.getByRole('button', { name: 'Continue' }).click();
}

/** The interface's texts in a language. */
const texts = (code: string) =>
  JSON.parse(readFileSync(`src/renderer/src/locales/${code}.json`, 'utf8')) as typeof english;

/** Answers both first questions the way a person does. */
async function pickLanguages(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'English', exact: true }).click();
  await page.getByRole('button', { name: 'Español', exact: true }).click();
  await acceptLegal(page);
  await page.getByRole('button', { name: 'Skip setup' }).click();
  await expect(page.getByText('¡Hola! Me llamo Harmony.')).toBeVisible();
}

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

test('moves her lips when she greets', async ({ harmony: { page } }) => {
  await expect(page.getByTestId('face')).toHaveAttribute('data-awake', 'true');
  await pickLanguages(page);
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
    await pickLanguages(first.page);
    await first.page.getByRole('button', { name: 'Connect an AI' }).click();
    await first.page.getByRole('button', { name: 'Sign in to OpenRouter' }).click();
    await expect(first.page.getByText('Finish signing in in your browser.')).toBeVisible();
    const opened = () => first.app.evaluate(() => (globalThis as { opened?: string }).opened);
    await expect.poll(opened).toContain('/auth?');
    expect(await stub.approve((await opened())!)).toContain('Harmony is connected');

    await expect(first.page.getByText('key ending in beef')).toBeVisible();
    await expect(first.page.getByText('47 of 50 free replies left today.')).toBeVisible();
    await expect(
      first.page.getByRole('dialog').getByText('Using Z.ai: GLM 5.3 (free)'),
    ).toBeVisible();
    await expect(first.page.getByRole('dialog').getByText('sent over the internet')).toBeVisible();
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
    await pickLanguages(page);
    await page.getByRole('button', { name: 'Connect an AI' }).click();
    await page.getByRole('button', { name: 'Use Ollama' }).click();
    await expect(page.getByRole('dialog').getByText('Using llama3.2')).toBeVisible();
    await expect(page.getByRole('dialog').getByText('stays on this computer')).toBeVisible();
    await page.getByRole('radio', { name: /^huge/ }).check();
    await expect(page.getByRole('dialog').getByText('Using huge')).toBeVisible();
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
    await pickLanguages(page);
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
async function say(page: Page, text: string): Promise<void> {
  await page.getByLabel('Your message').fill(text);
  await page.getByLabel('Your message').press('Enter');
}
const log = (page: Page) => page.getByRole('log');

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
        async ({ kind, address, key, legal_accepted }) => {
          const { settings, models, openRouter } = window.api;
          await settings.set({
            known_language: 'en',
            learning_language: 'es',
            setup_done: true,
            legal_accepted,
          });
          if (kind === 'openrouter') await openRouter.saveKey({ key, remember: true });
          else await models.setLocalServer({ kind, address });
          // Too big for most computers, so Harmony never picks it herself.
          const model = 'google/gemma-4-26b-a4b';
          if (kind === 'lmstudio') await settings.set({ model: { provider: 'local', model } });
        },
        { kind, address: server.url, key: GOOD_KEY, legal_accepted },
      );
      // The languages were set behind the screen's back.
      await first.page.reload();
      await say(first.page, 'Hi');
      await expect(log(first.page)).toContainText('¡Hola!A translationNow you try.');
      await quit(first.app);

      const { page } = await launch(servers);
      await expect(log(page).getByText('Hi', { exact: true })).toBeVisible();
      await expect(log(page).getByText('¡Hola!', { exact: true })).toBeVisible();
      await say(page, 'Hola');
      await expect(log(page).getByText('¡Muy bien!')).toBeVisible();
      expect(JSON.stringify(server.chats[1]!.body.messages)).toContain('¡Hola!');
      expect(server.chats).toHaveLength(2);
    } finally {
      await Promise.all([server.close(), openRouter.close()]);
    }
  });
}

test('asks both questions once, in the language the learner speaks', async ({ launch }) => {
  const first = await launch();
  const { page } = first;
  // Which language comes first depends on the computer.
  await expect(page.getByRole('heading', { level: 2 })).toBeVisible();
  await expect(page.getByRole('listitem')).toHaveCount(31);
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Deutsch' }).click();
  await expect(page.getByRole('heading', { name: 'Was möchtest du lernen?' })).toBeFocused();
  await expect(page.getByRole('listitem')).toHaveCount(30);
  // Now the interface is in German too.
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await page.getByRole('button', { name: texts('de').languages.back }).click();
  await page.getByRole('button', { name: 'Español', exact: true }).click();
  await page.getByRole('button', { name: 'العربية' }).click();
  const es = texts('es');
  await page.getByRole('checkbox', { name: es.legal.accept }).check();
  await page.getByRole('button', { name: es.legal.continue }).click();
  await page.getByRole('button', { name: es.setup.skip }).click();
  await expect(log(page)).toContainText('اسمي هارموني');
  await expect(log(page)).toContainText('Me alegra mucho que estés aquí.');
  await quit(first.app);
  const again = await launch();
  await expect(again.page.getByLabel(es.languages.learning)).toHaveValue('ar');
  // Choosing another language to explain in turns the interface with it, right to left for Arabic.
  await again.page.getByLabel(es.languages.learning).selectOption('de');
  await again.page.getByLabel(es.languages.speak).selectOption('ar');
  const ar = texts('ar');
  await expect(again.page.getByRole('button', { name: ar.chat.new })).toBeVisible();
  await expect(again.page.locator('html')).toHaveAttribute('dir', 'rtl');
  expect(await axe(again.page)).toEqual([]);
});

test('switches languages, comes back to the lesson, and starts a new one', async ({ launch }) => {
  const server = await startModelServer();
  server.state.answers = [reply('¡Muy bien!')];
  try {
    const { page, problems } = await launch({ HARMONY_OLLAMA_URL: server.url });
    await pickLanguages(page);
    await page.evaluate(
      (address) => window.api.models.setLocalServer({ kind: 'ollama', address }),
      server.url,
    );
    await say(page, 'Remember this');
    await expect(log(page).getByText('¡Muy bien!')).toBeVisible();
    expect(await axe(page)).toEqual([]);

    const learning = page.getByLabel('Learning');
    await expect(learning.getByRole('option', { name: 'English' })).toHaveCount(0);
    await learning.selectOption('ja');
    await expect(log(page)).toContainText('ハーモニーです');
    await expect(log(page)).not.toContainText('Remember this');
    await learning.selectOption('es');
    await expect(log(page)).toContainText('Remember this');
    await page.getByRole('button', { name: 'New lesson' }).click();
    await expect(log(page)).not.toContainText('Remember this');
    await expect(log(page)).toContainText('¡Hola de nuevo!');
    expect(problems).toEqual([]);
  } finally {
    await server.close();
  }
});

test('stops, says what is wrong, and tries again when asked', async ({ harmony: { page } }) => {
  const server = await startModelServer();
  try {
    await pickLanguages(page);
    // No AI yet: the words are kept.
    await say(page, 'Teach me');
    await expect(log(page)).toContainText('Harmony has no AI to answer with.');
    await page.evaluate(
      (address) => window.api.models.setLocalServer({ kind: 'ollama', address }),
      server.url,
    );
    server.state.hang = true;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText('Harmony is thinking…')).toBeVisible();
    await expect.poll(() => server.chats.length).toBe(1);
    await page.getByRole('button', { name: 'Stop' }).click();
    await expect(log(page)).toContainText('You stopped Harmony here.');
    server.state.hang = false;
    server.state.answers = [reply('Claro')];
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(log(page).getByText('Claro')).toBeVisible();
    await expect(log(page).getByText('Teach me')).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
  } finally {
    await server.close();
  }
});

/** Empty files of the right size, for the stand-in engines. */
function pretendDownloaded(userData: string, ...parts: VoicePart[]): void {
  for (const model of parts.flatMap((part) => PART_MODELS[part])) {
    const folder = join(userData, 'voice-models', model);
    mkdirSync(folder, { recursive: true });
    for (const { path, bytes } of VOICE_MODELS[model]) {
      writeFileSync(join(folder, path), '');
      truncateSync(join(folder, path), bytes);
    }
  }
}

test('offers her voice, and never downloads it by itself', async ({ harmony: { page } }) => {
  await pickLanguages(page);
  await expect(page.getByText('Her voice is a free download.')).toBeVisible();
  await page.getByRole('button', { name: 'Get her voice' }).click();
  await expect(page.getByRole('button', { name: 'Download (145 MB)' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download (376 MB)' })).toBeVisible();
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Text only' }).click();
  await expect(page.getByText('Her voice is a free download.')).toHaveCount(0);
  // Talking needs her hearing first.
  await page.getByRole('button', { name: 'Talk', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Harmony’s voice' })).toBeVisible();
});

test('speaks aloud, in the voice the person picks', async ({ launch, userData }) => {
  pretendDownloaded(userData, 'speaking');
  const { page, problems } = await launch();
  await pickLanguages(page);
  const line = log(page).locator('[data-speaking=true]');
  await expect(line).toHaveText(/¡Hola!/);
  // The next line starts only when the sound has ended.
  await expect(line).not.toHaveText(/¡Hola!/);
  await page.getByRole('button', { name: 'Voice settings' }).click();
  await page.getByRole('radio', { name: 'Voice 3' }).check();
  await page.getByRole('button', { name: 'Play Voice 3' }).click();
  await expect
    .poll(() => page.evaluate(() => window.api.settings.get()))
    .toMatchObject({ speaker: 2, voice_on: true });
  expect(await axe(page)).toEqual([]);
  await page.getByRole('button', { name: /^Remove/ }).click();
  await expect(page.getByRole('button', { name: 'Download (145 MB)' })).toBeVisible();
  expect(problems).toEqual([]);
});

test('listens, shows what she heard, and sends it', async ({ launch, userData }) => {
  pretendDownloaded(userData, 'speaking', 'hearing');
  const server = await startModelServer();
  server.state.answers = [reply('¡Encantada, Ana!')];
  try {
    const { page, problems } = await launch({ HARMONY_OLLAMA_URL: server.url });
    await pickLanguages(page);
    await page.evaluate(
      (address) => window.api.models.setLocalServer({ kind: 'ollama', address }),
      server.url,
    );
    await page.getByRole('button', { name: 'Talk', exact: true }).click();
    const box = page.getByLabel('Your message');
    await expect(box).toHaveValue(/Me llamo Ana\./);
    expect(await axe(page)).toEqual([]);
    // Turned off in the middle of the next sound: what she heard before is still sent.
    await page.evaluate(async () => {
      const sound = new Promise<void>((done) => {
        const stop = window.api.voice.onActivity(({ speaking }) => {
          if (!speaking) return;
          stop();
          done();
        });
      });
      await sound;
      document.querySelector<HTMLButtonElement>('button[aria-pressed=true]')!.click();
    });
    await expect(page.getByRole('button', { name: 'Talk', exact: true })).toBeVisible();
    expect(await page.evaluate(() => window.api.voice.frames(new Float32Array(1_600)))).toBe(false);
    await expect(log(page).getByText('¡Encantada, Ana!')).toBeVisible();
    await expect(box).toHaveValue('');
    expect(problems).toEqual([]);
  } finally {
    await server.close();
  }
});

test('plans the lesson, and shows what was learned', async ({ launch, userData }) => {
  const server = await startModelServer();
  const found = JSON.stringify({
    items: [{ n: 0, text: '¡Buenas noches!', meaning: 'Good night!' }],
    checks: [],
    understanding: 'A2',
    production: 'A1',
  });
  const isReview = (body: Record<string, unknown>) => JSON.stringify(body).includes('"checks');
  server.state.answers = [({ body }) => (isReview(body) ? found : reply('¡Buenas noches!'))];
  try {
    const { page, problems } = await launch({ HARMONY_OLLAMA_URL: server.url });
    await pickLanguages(page);
    await page.evaluate(
      (address) => window.api.models.setLocalServer({ kind: 'ollama', address }),
      server.url,
    );
    await expect(page.getByText('Conversation', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Do something else' }).click();
    await expect(page.getByText('because you wanted something else')).toBeVisible();
    for (const text of ['How do I say good night?', 'Buenas noches']) {
      await say(page, text);
      await expect(log(page).getByText(text, { exact: true })).toBeVisible();
      await expect(page.getByText('Harmony is thinking…')).toHaveCount(0);
      await expect(page.getByRole('button', { name: 'Stop' })).toHaveCount(0, { timeout: 15_000 });
    }
    // A new lesson looks back at the last one.
    await page.getByRole('button', { name: 'New lesson' }).click();
    await expect(log(page)).toContainText('¡Hola de nuevo!');
    await expect
      .poll(() => page.evaluate(async () => (await window.api.teaching.progress())?.total))
      .toBe(1);
    await page.getByRole('button', { name: 'Progress' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('Good night!')).toBeVisible();
    await expect(dialog.getByText('A2')).toBeVisible();
    expect(await axe(page)).toEqual([]);
    await dialog.getByRole('combobox', { name: /^Writing/ }).selectOption('less');
    await dialog.getByRole('button', { name: 'Remove ¡Buenas noches!' }).click();
    await expect(dialog.getByText('Good night!')).toHaveCount(0);
    expect(await page.evaluate(() => window.api.settings.get())).toMatchObject({
      method_preferences: { writing: 'less' },
    });
    expect(problems).toEqual([]);
  } finally {
    await server.close();
  }
  expect(existsSync(join(userData, 'harmony.db'))).toBe(true);
});

test('guides a new person to their first conversation', async ({ launch, userData }) => {
  // Her voice is still missing, as for someone who downloads only her hearing.
  pretendDownloaded(userData, 'hearing');
  const server = await startModelServer();
  server.state.answers = [reply('¡Encantada!')];
  try {
    const { app, page, problems } = await launch({ HARMONY_OLLAMA_URL: server.url });
    await page.getByRole('button', { name: 'English', exact: true }).click();
    await page.getByRole('button', { name: 'Español', exact: true }).click();

    await expect(page.getByRole('heading', { name: 'Before you start' })).toBeFocused();
    await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled();
    await expect(page.getByRole('checkbox', { name: /can change at any time/ })).toBeVisible();
    expect(await axe(page)).toEqual([]);
    await page.getByRole('button', { name: 'Read the Privacy Policy' }).click();
    await expect(page.getByRole('heading', { name: 'Your microphone' })).toBeVisible();
    expect(await axe(page)).toEqual([]);
    await page.getByRole('button', { name: 'Back' }).click();
    await acceptLegal(page);

    await expect(page.getByRole('heading', { name: 'Connect an AI' })).toBeFocused();
    await expect(page.getByRole('button', { name: 'Do this later' })).toBeVisible();
    expect(await axe(page)).toEqual([]);
    await page.getByRole('button', { name: 'Use Ollama' }).click();
    await expect(page.getByText(/^Ready\. Harmony will use/)).toBeVisible();
    await page.getByRole('button', { name: 'Next' }).click();

    await expect(page.getByRole('heading', { name: 'Give Harmony her voice' })).toBeFocused();
    expect(await axe(page)).toEqual([]);
    await page.getByRole('button', { name: 'Do this later' }).click();

    await expect(page.getByRole('heading', { name: 'Test your microphone' })).toBeFocused();
    await page.getByRole('button', { name: 'Test my microphone' }).click();
    await expect(page.getByText('Harmony heard: “Me llamo Ana.”')).toBeVisible();
    // The names of the microphones are known once one is in use.
    const microphone = page.getByRole('combobox', { name: /^Microphone/ });
    await microphone.selectOption({ index: 1 });
    await expect(page.getByRole('button', { name: 'Test my microphone' })).toBeVisible();
    const chosen = await microphone.inputValue();
    expect(chosen).not.toBe('');
    expect(await page.evaluate(() => window.api.settings.get())).toMatchObject({
      microphone: chosen,
    });
    await page.getByRole('button', { name: 'Test my microphone' }).click();
    await expect(page.getByText('Harmony heard: “Me llamo Ana.”')).toBeVisible();
    expect(await axe(page)).toEqual([]);
    await page.getByRole('button', { name: 'Start my first lesson' }).click();

    await expect(log(page)).toContainText('Me llamo Harmony');
    await say(page, 'Hola');
    await expect(log(page).getByText('¡Encantada!')).toBeVisible();
    expect(problems).toEqual([]);
    await quit(app);
  } finally {
    await server.close();
  }
  const again = await launch();
  await expect(log(again.page)).toContainText('¡Encantada!');
});

test('shows what she is made with, looks for updates, and forgets everything', async ({
  launch,
  userData,
}) => {
  const emails = await startEmailStub();
  const { app, page, problems } = await launch({
    HARMONY_FAKE_UPDATE: 'download',
    HARMONY_EMAIL_URL: emails.url,
  });
  await pickLanguages(page);
  await page.getByRole('button', { name: 'About', exact: true }).click();
  const about = page.getByRole('dialog');
  await about.getByRole('button', { name: 'Look now' }).click();
  await expect(about.getByText('Version 99.0.0 is out.')).toBeVisible();
  await expect(about.getByRole('button', { name: 'Open the download page' })).toBeVisible();
  await about.getByText('Open-source licenses', { exact: true }).click();
  await about.getByText(/^Supertonic 3 \(Supertone/).click();
  await expect(about.locator('pre', { hasText: 'BigScience Open RAIL-M License' })).toBeVisible();
  await expect(about.getByText(/^react 19/)).toBeVisible();
  expect(await axe(page)).toEqual([]);
  // Only addresses in the legal texts may be opened.
  const refused = await page.evaluate(() =>
    window.api.app.openLegalLink('https://example.com').then(
      () => false,
      () => true,
    ),
  );
  expect(refused).toBe(true);
  expect(problems).toEqual([]);

  // Sharing an email needs a tick. Taking it back works from the same computer.
  await about.getByRole('textbox', { name: 'Your email' }).fill('ana@example.com');
  await about.getByRole('button', { name: 'Share my email' }).click();
  await expect(about.getByRole('alert')).toHaveText(/Tick the box first/);
  expect(emails.requests).toEqual([]);
  await about.getByRole('checkbox', { name: /Share my email with Quanhex/ }).check();
  await about.getByRole('button', { name: 'Share my email' }).click();
  await about.getByRole('button', { name: 'Take my email back' }).click();
  await expect(about.getByText('Your email was deleted from our list.')).toBeVisible();
  expect(emails.requests).toEqual(['/signup', '/delete']);
  await emails.close();

  expect(existsSync(join(userData, 'harmony.db'))).toBe(true);
  await about.getByRole('button', { name: 'Delete everything' }).click();
  const ended = new Promise((done) => processes.get(app)!.once('exit', done));
  await about.getByRole('button', { name: 'Delete everything now' }).click();
  await ended;
  for (const file of ['harmony.db', 'harmony.db-wal', 'secrets.bin', 'voice-models']) {
    expect(existsSync(join(userData, file))).toBe(false);
  }
  const again = await launch();
  await expect(again.page.getByRole('listitem')).toHaveCount(31);
});

/** The email API, without a database. */
async function startEmailStub() {
  const requests: string[] = [];
  const server = createServer((request, response) => {
    requests.push(request.url ?? '');
    request.resume();
    response.setHeader('content-type', 'application/json');
    response.end(JSON.stringify({ token: 'a'.repeat(64), deleted: true }));
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const { port } = server.address() as AddressInfo;
  return {
    ...{ requests, url: `http://127.0.0.1:${port}` },
    close: () => new Promise((done) => server.close(done)),
  };
}

test('tells people when the agreement changed, and asks them again', async ({ launch }) => {
  const first = await launch();
  await pickLanguages(first.page);
  // As if they had accepted an older version.
  await first.page.evaluate((accepted) => window.api.settings.set({ legal_accepted: accepted }), {
    ...legal_accepted,
    terms: '2020-01-01',
  });
  await quit(first.app);
  const { page } = await launch();
  await expect(page.getByRole('heading', { name: 'Something changed' })).toBeVisible();
  await expect(page.getByLabel('Your message')).toHaveCount(0);
  await acceptLegal(page);
  await expect(page.getByLabel('Your message')).toBeVisible();
});
