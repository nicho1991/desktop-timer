import { app, ipcMain, Menu } from 'electron';
import type { BrowserWindow } from 'electron';

import appConfig from '../shared/app-config.json';
import { IPC_CHANNELS } from '../shared/bridge';
import { parseAccentColor } from './accent-color';
import { parseDoubleClickInterval } from './double-click-interval';
import { readKdeGlobals } from './kde-globals';
import { readRememberedPosition } from './position-store';
import { createWidgetWindow } from './widget-window';

if (process.platform === 'linux') {
  app.commandLine.appendSwitch('ozone-platform', appConfig.ozonePlatform);
}

let widgetWindow: BrowserWindow | null = null;

const hasSingleInstanceLock = app.requestSingleInstanceLock();

if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (widgetWindow !== null && !widgetWindow.isDestroyed()) {
      widgetWindow.showInactive();
    }
  });

  void app.whenReady().then(() => {
    Menu.setApplicationMenu(null);

    const kdeGlobals = readKdeGlobals();
    const accentColor = parseAccentColor(kdeGlobals);
    const doubleClickIntervalMs = parseDoubleClickInterval(kdeGlobals);
    ipcMain.handle(IPC_CHANNELS.accentColor, () => accentColor);
    ipcMain.handle(IPC_CHANNELS.doubleClickInterval, () => doubleClickIntervalMs);

    widgetWindow = createWidgetWindow(readRememberedPosition());
  });

  app.on('window-all-closed', () => {
    app.quit();
  });
}
