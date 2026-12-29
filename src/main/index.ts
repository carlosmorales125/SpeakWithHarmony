import { join } from 'node:path';
import { app, BrowserWindow, dialog } from 'electron';
import { registerAppScheme, serveApp } from './app-protocol';
import { createWindow, lockDownWebContents, refusePermissions } from './window';

// Only a development copy may load its page from the dev server.
const devServerUrl = app.isPackaged ? undefined : process.env.ELECTRON_RENDERER_URL;

function openWindow(): void {
  const { loaded } = createWindow({
    devServerUrl,
    stateFile: join(app.getPath('userData'), 'window.json'),
  });
  loaded.catch((error: unknown) => {
    console.error(error);
    dialog.showErrorBox('SpeakWithHarmony', 'Harmony could not open. Please install her again.');
    app.exit(1);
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
  void app.whenReady().then(() => {
    refusePermissions();
    serveApp(join(import.meta.dirname, '../renderer'));
    openWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) openWindow();
    });
  });
}
