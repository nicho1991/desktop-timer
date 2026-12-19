import { app, BrowserWindow, ipcMain, Menu, screen } from 'electron';
import type { IpcMainEvent } from 'electron';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

import { DEFAULT_ACCENT_COLOR, parseAccentColor } from './accent-color';
import { defaultWindowBounds, idleWindowSize, isPointOnIdleWidget } from './widget-geometry';

const APP_NAME = 'Desktop Timer';
const ACCENT_REQUEST_CHANNEL = 'accent-color:get';
const RENDERER_READY_CHANNEL = 'renderer:ready';
const MOUSE_TRACKING_INTERVAL_MS = 25;

if (process.platform === 'linux') {
  app.commandLine.appendSwitch('ozone-platform', 'x11');
}

function readAccentColor(): string {
  try {
    const kdeGlobals = readFileSync(path.join(homedir(), '.config', 'kdeglobals'), 'utf8');
    return parseAccentColor(kdeGlobals);
  } catch {
    return DEFAULT_ACCENT_COLOR;
  }
}

function createMainWindow(): BrowserWindow {
  const size = idleWindowSize();
  const workArea = screen.getPrimaryDisplay().workArea;
  const bounds = defaultWindowBounds(workArea, size);

  const window = new BrowserWindow({
    ...bounds,
    title: APP_NAME,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    movable: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    hasShadow: false,
    // On Linux a non-focusable window is unmanaged: it stays above fullscreen
    // windows, is visible on every desktop, and never enters the taskbar or the
    // window switcher.
    focusable: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
    },
  });

  window.setMenuBarVisibility(false);
  window.setAlwaysOnTop(true);
  window.setSkipTaskbar(true);
  window.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => {
    event.preventDefault();
  });

  let readyToShow = false;
  let rendererReady = false;
  let shown = false;

  const showWhenReady = (): void => {
    if (shown || !readyToShow || !rendererReady) {
      return;
    }
    shown = true;
    window.showInactive();
  };

  const onRendererReady = (event: IpcMainEvent): void => {
    if (event.sender === window.webContents) {
      rendererReady = true;
      showWhenReady();
    }
  };

  window.once('ready-to-show', () => {
    readyToShow = true;
    showWhenReady();
  });
  ipcMain.on(RENDERER_READY_CHANNEL, onRendererReady);

  // The transparent margin is click-through; only the visible Idle Circle receives
  // pointer input.
  let ignoreMouseEvents = true;
  window.setIgnoreMouseEvents(true);
  const updateMousePassthrough = (): void => {
    if (window.isDestroyed()) {
      return;
    }
    const cursorPoint = screen.getCursorScreenPoint();
    const shouldIgnore = !isPointOnIdleWidget(window.getBounds(), cursorPoint);
    if (shouldIgnore === ignoreMouseEvents) {
      return;
    }
    ignoreMouseEvents = shouldIgnore;
    window.setIgnoreMouseEvents(shouldIgnore);
  };
  const mouseTrackingTimer = setInterval(updateMousePassthrough, MOUSE_TRACKING_INTERVAL_MS);

  window.on('closed', () => {
    clearInterval(mouseTrackingTimer);
    ipcMain.removeListener(RENDERER_READY_CHANNEL, onRendererReady);
  });

  window.loadFile(path.join(__dirname, '..', 'renderer', 'index.html')).catch((error: unknown) => {
    console.error('Failed to load the Widget renderer', error);
    app.quit();
  });

  return window;
}

let mainWindow: BrowserWindow | null = null;

const hasSingleInstanceLock = app.requestSingleInstanceLock();

if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow !== null && !mainWindow.isDestroyed()) {
      mainWindow.showInactive();
    }
  });

  void app.whenReady().then(() => {
    Menu.setApplicationMenu(null);

    const accentColor = readAccentColor();
    ipcMain.handle(ACCENT_REQUEST_CHANNEL, () => accentColor);
    mainWindow = createMainWindow();
  });

  app.on('window-all-closed', () => {
    app.quit();
  });
}
