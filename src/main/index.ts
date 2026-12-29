import { join } from 'node:path';
import { app, BrowserWindow, dialog, ipcMain } from 'electron';
import { registerAppScheme, serveApp } from './app-protocol';
import { looksEncrypted } from './db/encryption';
import { createIpcRegistrar } from './ipc/register';
import { isAppUrl } from './security';
import { electronVault } from './services/electron-vault';
import { SecretsService } from './services/secrets-service';
import { SettingsService } from './services/settings-service';
import { spawnWorker } from './services/spawn-worker';
import { WorkerHost } from './services/worker-host';
import { openStorage } from './storage';
import { createWindow, lockDownWebContents, refusePermissions } from './window';

// Only a development copy may load its page from the dev server.
const devServerUrl = app.isPackaged ? undefined : process.env.ELECTRON_RENDERER_URL;

function fail(error: unknown): void {
  console.error(error);
  dialog.showErrorBox('SpeakWithHarmony', 'Harmony could not open. Please install her again.');
  app.exit(1);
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
  const storage = openStorage({
    file: databaseFile,
    migrationsFolder: app.isPackaged
      ? join(process.resourcesPath, 'migrations')
      : join(root, 'src/main/db/migrations'),
    key: await secrets.databaseKey({ canMake: !looksEncrypted(databaseFile) }),
  });
  const settings = new SettingsService(storage.database);
  const worker = new WorkerHost({
    spawn: () => spawnWorker(join(root, 'out/main/worker.js'), process.env),
    secrets: () => ({
      openRouterKey: secrets.openRouterKey,
      localServerKey: secrets.localServerKey,
    }),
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
  }));
  handle('settings:get', () => settings.get());
  handle('settings:set', (patch) => settings.update(patch));

  let stopped = false;
  app.on('will-quit', (event) => {
    if (stopped) return;
    event.preventDefault();
    void worker.stop().finally(() => {
      stopped = true;
      storage.database?.close();
      app.quit();
    });
  });

  refusePermissions();
  serveApp(join(import.meta.dirname, '../renderer'));
  worker.start();
  openWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) openWindow();
  });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  registerAppScheme();
  lockDownWebContents(devServerUrl);
  app.on('second-instance', () => {
    const window = BrowserWindow.getAllWindows()[0];
    if (!window) return;
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
  });
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
  void app.whenReady().then(start).catch(fail);
}
