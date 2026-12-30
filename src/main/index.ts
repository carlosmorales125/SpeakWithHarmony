import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { totalmem } from 'node:os';
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  net,
  session,
  shell,
  systemPreferences,
} from 'electron';
import { EXTERNAL_LINKS, ipcEvents, type IpcEvent, type IpcPayload } from '@shared/ipc-contract';
import { EMAIL_API } from '@shared/email';
import { legalLinks } from '@shared/legal';
import { firstTaught } from '@shared/languages';
import { DEFAULT_ADDRESSES } from '@shared/local-server';
import electronUpdater from 'electron-updater';
import type { UpdateStatus } from '@shared/updates';
import { registerAppScheme, serveApp } from './app-protocol';
import { openDatabase } from './db';
import { looksEncrypted } from './db/encryption';
import { createIpcRegistrar } from './ipc/register';
import { isAppUrl, isSafeExternalUrl } from './security';
import { callbackPage } from './services/callback-page';
import { ConversationService } from './services/conversation-service';
import { electronVault } from './services/electron-vault';
import { LearnerStore } from './services/learner-store';
import { LessonStore } from './services/lesson-store';
import { LocalModels } from './services/local-models';
import { ModelCatalog } from './services/model-catalog';
import { ModelService } from './services/model-service';
import { OpenRouterService } from './services/openrouter-service';
import { SecretsService } from './services/secrets-service';
import { SettingsService } from './services/settings-service';
import { spawnWorker } from './services/spawn-worker';
import { Teacher } from './services/teacher';
import { WorkerHost } from './services/worker-host';
import { openStorage } from './storage';
import { VoiceDownloads } from './voice/downloads';
import { allowOnlyMicrophone, microphoneAllowed } from './voice/microphone-access';
import { Voice } from './voice/voice';
import { FakeUpdater } from './services/fake-updater';
import { deleteEverything } from './services/delete-everything';
import { EmailService } from './services/email-service';
import { textsIn } from './services/texts';
import { canInstallUpdates, UpdateService, updaterKind } from './services/update-service';
import { createWindow, lockDownWebContents } from './window';
import { workerEnvironment } from './worker-environment';

// Only a development copy may load its page from the dev server.
const devServerUrl = app.isPackaged ? undefined : process.env.ELECTRON_RENDERER_URL;

/** Tests use stand-ins on this computer, so they never reach the real ones. */
const testAddress = (name: string) => (app.isPackaged ? undefined : process.env[name]);

function tellWindow<E extends IpcEvent>(event: E, payload: IpcPayload<E>): void {
  const checked = ipcEvents[event].parse(payload);
  for (const window of BrowserWindow.getAllWindows()) window.webContents.send(event, checked);
}

/** She shows the text without sound rather than wait any longer. */
const SPEAK_TIMEOUT_MS = 20_000;

function focusWindow(): void {
  const window = BrowserWindow.getAllWindows()[0];
  if (!window) return;
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
}

async function openInBrowser(url: string): Promise<void> {
  if (!isSafeExternalUrl(url)) throw new Error('Refused to open an address');
  await shell.openExternal(url);
}

/** The computer's language, when Harmony speaks it. */
const systemLanguage = () => firstTaught(app.getPreferredSystemLanguages());

function fail(error: unknown): void {
  console.error(error);
  dialog.showErrorBox('SpeakWithHarmony', textsIn(systemLanguage() ?? 'en').system.couldNotOpen);
  app.exit(1);
}

function createUpdates(
  settings: SettingsService,
  onChange: (status: UpdateStatus) => void,
): UpdateService {
  // `install`, `download` or `latest`: what the stand-in finds.
  const fake = testAddress('HARMONY_FAKE_UPDATE');
  const { APPIMAGE: appImage } = process.env;
  const realUpdater = () =>
    updaterKind({ platform: process.platform, appImage }) === 'appimage'
      ? new electronUpdater.AppImageUpdater()
      : electronUpdater.autoUpdater;
  // A copy started from the source code never checks.
  const updater = app.isPackaged ? realUpdater() : new FakeUpdater(fake === 'latest');
  // UpdateService logs what matters.
  if ('logger' in updater) updater.logger = null;
  return new UpdateService({
    updater,
    current: app.getVersion(),
    installed: app.isPackaged || fake !== undefined,
    install: fake
      ? fake === 'install'
      : canInstallUpdates({ platform: process.platform, signed: isSigned(), appImage }),
    // Nothing goes online before the agreement is accepted.
    automatic: () => settings.get().update_check && settings.get().legal_accepted !== null,
    now: Date.now,
    every: (run) => {
      const timer = setInterval(() => void run(), 24 * 60 * 60 * 1_000);
      return () => clearInterval(timer);
    },
    onChange,
    log: (message) => console.warn(message),
  });
}

/** Set by electron-builder.config.mjs when the build has a signature people's systems trust. */
function isSigned(): boolean {
  const manifest = readFileSync(join(app.getAppPath(), 'package.json'), 'utf8');
  const { harmonySigned } = JSON.parse(manifest) as { harmonySigned?: Record<string, boolean> };
  return harmonySigned?.[process.platform] === true;
}

function openWindow(): void {
  const { loaded } = createWindow({
    devServerUrl,
    stateFile: join(app.getPath('userData'), 'window.json'),
    preloadFile: join(app.getAppPath(), 'out/preload/index.cjs'),
  });
  loaded.catch(fail);
}

async function start(): Promise<void> {
  const userData = app.getPath('userData');
  const root = app.getAppPath();
  const databaseFile = join(userData, 'harmony.db');

  const secrets = await SecretsService.open(join(userData, 'secrets.bin'), electronVault);
  const migrationsFolder = app.isPackaged
    ? join(process.resourcesPath, 'migrations')
    : join(root, 'src/main/db/migrations');
  const storage = openStorage({
    file: databaseFile,
    migrationsFolder,
    key: await secrets.databaseKey({ canMake: !looksEncrypted(databaseFile) }),
  });
  const settings = new SettingsService(storage.database);
  const worker = new WorkerHost({
    spawn: () => spawnWorker(join(root, 'out/main/worker.js'), workerEnvironment(process.env, app)),
    onSaid: (said) => conversation.said(said),
    onActivity: (activity) => tellWindow('voice:activity', activity),
    onHeard: (heard) => tellWindow('voice:heard', heard),
    secrets: () => ({
      openRouterKey: secrets.openRouterKey,
      localServerKey: secrets.localServerKey,
    }),
  });

  // Electron's fetch follows the system's proxy settings. Node's doesn't.
  const fetch = (url: string, init: RequestInit) => net.fetch(url, init);
  const openRouterUrl = testAddress('HARMONY_OPENROUTER_URL') ?? 'https://openrouter.ai';
  const refreshSecrets = () => void worker.refreshSecrets();
  const openRouter = new OpenRouterService({
    baseUrl: openRouterUrl,
    fetch,
    secrets,
    openBrowser: openInBrowser,
    callbackPage: (outcome) =>
      callbackPage(outcome, settings.get().known_language ?? systemLanguage() ?? 'en'),
    onChange: refreshSecrets,
  });
  const local = new LocalModels({
    fetch,
    totalMemory: totalmem(),
    defaults: {
      ollama: testAddress('HARMONY_OLLAMA_URL') ?? DEFAULT_ADDRESSES.ollama,
      lmstudio: testAddress('HARMONY_LMSTUDIO_URL') ?? DEFAULT_ADDRESSES.lmstudio,
    },
  });
  const models = new ModelService({
    openRouterUrl,
    settings: { get: () => settings.get(), update: (patch) => settings.update(patch) },
    isConnected: () => secrets.openRouterKey !== null,
    catalog: new ModelCatalog({ baseUrl: openRouterUrl, fetch }),
    local,
    secrets,
    onSecretsChange: refreshSecrets,
  });

  // If the saved lessons can't be opened, new ones last until the app closes.
  const database = storage.database ?? openDatabase({ file: ':memory:', migrationsFolder });
  const lessons = new LessonStore(database);
  const learners = new LearnerStore(database);
  const teacher = new Teacher({
    ...{ lessons, learners },
    settings: () => settings.get(),
    canTalk: () => downloads.isReady('hearing'),
    target: () => models.target(),
    review: (input) => worker.callWhenReady('tutor:review', input),
    stopReview: (askId) => void worker.call('tutor:stop', { askId }).catch(() => {}),
    onActivity: (activity) => tellWindow('teaching:activity', activity),
  });
  const conversation = new ConversationService({
    ...{ store: lessons, teacher },
    settings: () => settings.get(),
    target: () => models.target(),
    ask: (input) => worker.callWhenReady('tutor:ask', input),
    stopAsking: (askId) => void worker.call('tutor:stop', { askId }).catch(() => {}),
    onTurn: (turn) => tellWindow('conversation:turn', turn),
  });

  const voiceFolder = testAddress('HARMONY_VOICE_FOLDER') ?? join(userData, 'voice-models');
  const downloads = new VoiceDownloads({
    folder: voiceFolder,
    fetch,
    onChange: (status) => tellWindow('voice:status', status),
  });
  const voice = new Voice({
    folder: voiceFolder,
    downloads,
    settings: () => settings.get(),
    microphoneAllowed: () =>
      testAddress('HARMONY_TEST_MICROPHONE')
        ? Promise.resolve(true)
        : microphoneAllowed(systemPreferences, process.platform),
    worker: {
      speak: (input) => worker.callWhenReady('voice:speak', input, { timeoutMs: SPEAK_TIMEOUT_MS }),
      listen: (input) => worker.callWhenReady('voice:listen', input),
      stopListening: () => worker.call('voice:stopListening', undefined),
      unload: (part) => worker.call('voice:unload', part),
    },
  });

  // Only the app's own page, in its main frame, may ask for anything.
  const handle = createIpcRegistrar(
    ipcMain,
    ({ senderFrame }) =>
      senderFrame !== null &&
      senderFrame.parent === null &&
      isAppUrl(senderFrame.url, devServerUrl),
  );
  handle('app:status', () => ({
    storage: storage.state,
    encrypted: storage.encrypted,
    worker: worker.status,
    systemLanguage: systemLanguage(),
  }));
  handle('settings:get', () => settings.get());
  handle('settings:set', (patch) => settings.update(patch));

  handle('app:openLink', (link) => openInBrowser(EXTERNAL_LINKS[link]));
  handle('openrouter:status', () => openRouter.status());
  handle('openrouter:connect', async (input) => {
    const result = await openRouter.connect(input);
    // The user is still in the browser; bring them back to see how it went.
    if (result.ok || result.reason !== 'cancelled') focusWindow();
    return result;
  });
  handle('openrouter:cancelConnect', () => openRouter.cancelConnect());
  handle('openrouter:saveKey', (input) => openRouter.saveKey(input));
  handle('openrouter:check', () => openRouter.check());
  handle('openrouter:removeKey', () => openRouter.removeKey());
  handle('models:overview', () => models.overview());
  handle('models:detectLocal', () => local.detect());
  handle('models:setLocalServer', (input) => models.setLocalServer(input));

  handle('conversation:open', () => conversation.open());
  handle('conversation:new', () => conversation.startNew());
  handle('conversation:send', ({ text, spoken }) => conversation.send(text, { spoken }));
  handle('conversation:retry', () => conversation.retry());
  handle('conversation:stop', () => conversation.stop());

  const progress = () => {
    const { known_language: known, learning_language: learning } = settings.get();
    return known && learning ? teacher.progress({ known, learning }) : null;
  };
  handle('teaching:activity', () => conversation.activity());
  handle('teaching:change', () => conversation.changeActivity());
  handle('teaching:progress', progress);
  handle('teaching:forgetItem', (id) => {
    learners.forgetItem(id);
    return progress();
  });
  handle('teaching:forgetAll', () => {
    const { learning_language: learning } = settings.get();
    if (learning) learners.forgetAll({ learning });
    return progress();
  });

  handle('voice:status', () => downloads.status());
  handle('voice:download', (part) => downloads.download(part));
  handle('voice:stopDownload', (part) => downloads.stop(part));
  handle('voice:remove', (part) => voice.remove(part));
  handle('voice:speak', (line) => voice.speak(line));
  handle('voice:hello', (speaker) => voice.hello(speaker));
  handle('voice:listen', () => voice.listen());
  handle('voice:stopListening', () => voice.stopListening());
  handle('voice:frames', (samples) => worker.call('voice:frames', samples));

  const updates = createUpdates(settings, (status) => tellWindow('updates:status', status));
  handle('updates:status', () => updates.status());
  handle('updates:check', () => updates.check());
  handle('updates:install', () => updates.install());

  const email = new EmailService({
    api: testAddress('HARMONY_EMAIL_URL') ?? EMAIL_API,
    setShared: (email_shared) => settings.update({ email_shared }),
    shared: () => settings.get().email_shared,
    token: { get: () => secrets.emailToken, set: (token) => secrets.setEmailToken(token) },
    fetch,
  });
  handle('email:share', ({ email: address }) =>
    email.share({ email: address, language: settings.get().known_language ?? 'en' }),
  );
  handle('email:remove', () => email.remove());

  handle('app:openLegalLink', async (url) => {
    if (!legalLinks().includes(url)) throw new Error('Refused to open an address');
    await shell.openExternal(url);
  });
  let deleting = false;
  handle('app:deleteEverything', () => {
    deleting = true;
    // After the answer has reached the window.
    setImmediate(() => app.quit());
  });

  let stopped = false;
  app.on('will-quit', (event) => {
    if (stopped) return;
    event.preventDefault();
    conversation.stop();
    teacher.close();
    updates.stop();
    void Promise.allSettled([worker.stop(), downloads.stopAll()]).then(() => {
      stopped = true;
      storage.database?.close();
      if (deleting) {
        const left = deleteEverything(userData);
        if (left.length > 0) {
          const { notDeleted } = textsIn(
            settings.get().known_language ?? systemLanguage() ?? 'en',
          ).system;
          dialog.showErrorBox('SpeakWithHarmony', `${notDeleted}\n\n${left.join('\n')}`);
        }
        if (app.isPackaged) app.relaunch();
      }
      app.quit();
    });
  });

  allowOnlyMicrophone(session.defaultSession, devServerUrl);
  serveApp(join(import.meta.dirname, '../renderer'));
  worker.start();
  openWindow();
  void updates.start();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) openWindow();
  });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  registerAppScheme();
  lockDownWebContents(devServerUrl);
  app.on('second-instance', focusWindow);
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
  void app.whenReady().then(start).catch(fail);
}
