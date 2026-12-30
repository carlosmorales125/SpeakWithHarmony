import { join } from 'node:path';
import { app, BrowserWindow, screen, session, type WebContents } from 'electron';
import { WINDOW_BACKGROUND } from '@shared/theme';
import { CrashReload } from './crash-reload';
import { APP_URL, isAppUrl } from './security';
import {
  MIN_SIZE,
  placeWindow,
  readWindowState,
  rememberWindow,
  wasMaximized,
} from './window-state';

/** Rules for every page the app ever opens, whoever opens it. */
export function lockDownWebContents(devServerUrl: string | undefined): void {
  app.on('web-contents-created', (_event, contents: WebContents) => {
    contents.setWindowOpenHandler(() => ({ action: 'deny' }));
    const guard = (event: Electron.Event, url: string) => {
      if (!isAppUrl(url, devServerUrl)) event.preventDefault();
    };
    contents.on('will-navigate', (event) => guard(event, event.url));
    contents.on('will-redirect', (event) => guard(event, event.url));
    contents.on('will-attach-webview', (event) => event.preventDefault());
  });
}

/** Nothing is granted yet. The microphone comes with Harmony's voice. */
export function refusePermissions(): void {
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, answer) =>
    answer(false),
  );
  session.defaultSession.setPermissionCheckHandler(() => false);
}

/** Opens the main window. `loaded` rejects when the interface can't be loaded. */
export function createWindow(options: {
  devServerUrl: string | undefined;
  stateFile: string;
  preloadFile: string;
}): {
  window: BrowserWindow;
  loaded: Promise<void>;
} {
  const saved = readWindowState(options.stateFile);
  const areas = [screen.getPrimaryDisplay(), ...screen.getAllDisplays()].map((d) => d.workArea);
  const icons = app.isPackaged
    ? join(process.resourcesPath, 'icons')
    : join(app.getAppPath(), 'build/resources');

  const window = new BrowserWindow({
    ...placeWindow(saved, areas),
    minWidth: MIN_SIZE.width,
    minHeight: MIN_SIZE.height,
    show: false,
    backgroundColor: WINDOW_BACKGROUND,
    title: 'SpeakWithHarmony',
    // macOS and Windows show the app's own icon; Linux needs it on the window.
    ...(process.platform === 'linux' && { icon: join(icons, 'window.png') }),
    webPreferences: {
      preload: options.preloadFile,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      devTools: !app.isPackaged,
    },
  });
  if (wasMaximized(saved)) window.maximize();
  rememberWindow(window, options.stateFile);
  window.once('ready-to-show', () => window.show());

  const crashes = new CrashReload();
  window.webContents.on('render-process-gone', (_event, { reason }) => {
    console.error(`The window's page went away (${reason})`);
    if (!window.isDestroyed() && crashes.mayReload(reason)) window.webContents.reload();
  });

  // A page still loading fails as soon as its window closes, before the window counts as destroyed.
  let closing = false;
  window.once('close', () => {
    closing = true;
  });
  const loaded = window.loadURL(options.devServerUrl ?? APP_URL).catch((error: unknown) => {
    // Closing the window while it loads is not a failure, nor is loading the page again.
    const replaced = (error as { code?: unknown }).code === 'ERR_ABORTED';
    if (!closing && !replaced && !window.isDestroyed()) throw error;
  });
  return { window, loaded };
}
