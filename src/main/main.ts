import { app, ipcMain, Menu } from 'electron';

import appConfig from '../shared/app-config.json';
import { IPC_CHANNELS } from '../shared/bridge';
import { parseAccentColor } from './accent-color';
import { parseDoubleClickInterval } from './double-click-interval';
import { readKdeGlobals } from './kde-globals';
import { readRememberedPosition } from './position-store';
import { createTray, destroyTray } from './tray';
import { createWidgetWindow } from './widget-window';
import type { WidgetWindows } from './widget-window';

if (process.platform === 'linux') {
  app.commandLine.appendSwitch('ozone-platform', appConfig.ozonePlatform);
}

let widgetWindows: WidgetWindows | null = null;

const hasSingleInstanceLock = app.requestSingleInstanceLock();

if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    widgetWindows?.show();
  });

  void app.whenReady().then(() => {
    Menu.setApplicationMenu(null);

    const kdeGlobals = readKdeGlobals();
    const accentColor = parseAccentColor(kdeGlobals);
    const doubleClickIntervalMs = parseDoubleClickInterval(kdeGlobals);
    ipcMain.handle(IPC_CHANNELS.accentColor, () => accentColor);
    ipcMain.handle(IPC_CHANNELS.doubleClickInterval, () => doubleClickIntervalMs);

    widgetWindows = createWidgetWindow(readRememberedPosition());
    createTray();
  });

  app.on('before-quit', () => {
    destroyTray();
  });

  app.on('window-all-closed', () => {
    app.quit();
  });
}
