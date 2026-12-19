import { app, BrowserWindow, ipcMain, Menu, screen } from 'electron';
import type { IpcMainEvent } from 'electron';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

import { parseAccentColor } from './accent-color';
import { parseDoubleClickInterval } from './double-click-interval';
import {
  capsuleWindowSize,
  defaultWindowBounds,
  idleWindowSize,
  isPointOnCapsuleWidget,
  isPointOnIdleWidget,
  resizeAroundAnchor,
} from './widget-geometry';
import type { TimerStatus, WidgetMove } from '../shared/timer';

const APP_NAME = 'Desktop Timer';
const ACCENT_REQUEST_CHANNEL = 'accent-color:get';
const DOUBLE_CLICK_INTERVAL_CHANNEL = 'double-click-interval:get';
const RENDERER_READY_CHANNEL = 'renderer:ready';
const TIMER_STATUS_CHANNEL = 'timer:status';
const DRAG_MOVE_CHANNEL = 'widget:drag-move';
const DRAG_STATE_CHANNEL = 'widget:dragging';
const MOUSE_TRACKING_INTERVAL_MS = 25;

if (process.platform === 'linux') {
  app.commandLine.appendSwitch('ozone-platform', 'x11');
}

function readKdeGlobals(): string {
  try {
    return readFileSync(path.join(homedir(), '.config', 'kdeglobals'), 'utf8');
  } catch {
    return '';
  }
}

function readAccentColor(): string {
  return parseAccentColor(readKdeGlobals());
}

function readDoubleClickInterval(): number {
  return parseDoubleClickInterval(readKdeGlobals());
}

function readWidgetMove(value: unknown): WidgetMove | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  if (!('dx' in value) || !('dy' in value)) {
    return null;
  }
  const { dx, dy } = value;
  if (typeof dx !== 'number' || typeof dy !== 'number') {
    return null;
  }
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
    return null;
  }

  return { dx: Math.round(dx), dy: Math.round(dy) };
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
  let timerStatus: TimerStatus = 'idle';
  let draggingWidget = false;
  let ignoreMouseEvents = true;

  // The transparent margin is click-through; only the visible Widget receives
  // pointer input.
  window.setIgnoreMouseEvents(true);
  const setMousePassthrough = (shouldIgnore: boolean): void => {
    if (shouldIgnore === ignoreMouseEvents) {
      return;
    }
    ignoreMouseEvents = shouldIgnore;
    window.setIgnoreMouseEvents(shouldIgnore);
  };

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

  const onTimerStatus = (event: IpcMainEvent, status: unknown): void => {
    if (event.sender !== window.webContents) {
      return;
    }
    if (status !== 'idle' && status !== 'running') {
      return;
    }
    if (status === timerStatus) {
      return;
    }
    timerStatus = status;
    const size = status === 'running' ? capsuleWindowSize() : idleWindowSize();
    window.setBounds(resizeAroundAnchor(window.getBounds(), size));
  };

  const onDragMove = (event: IpcMainEvent, move: unknown): void => {
    if (event.sender !== window.webContents) {
      return;
    }
    const delta = readWidgetMove(move);
    if (delta === null || (delta.dx === 0 && delta.dy === 0)) {
      return;
    }
    const bounds = window.getBounds();
    window.setBounds({ ...bounds, x: bounds.x + delta.dx, y: bounds.y + delta.dy });
  };

  const onDragging = (event: IpcMainEvent, isDragging: unknown): void => {
    if (event.sender !== window.webContents || typeof isDragging !== 'boolean') {
      return;
    }
    draggingWidget = isDragging;
    if (draggingWidget) {
      // A dragging Widget follows the pointer, so the cursor can sit outside the
      // visible shape for a frame; keep receiving pointer events regardless.
      setMousePassthrough(false);
    }
  };

  window.once('ready-to-show', () => {
    readyToShow = true;
    showWhenReady();
  });
  ipcMain.on(RENDERER_READY_CHANNEL, onRendererReady);
  ipcMain.on(TIMER_STATUS_CHANNEL, onTimerStatus);
  ipcMain.on(DRAG_MOVE_CHANNEL, onDragMove);
  ipcMain.on(DRAG_STATE_CHANNEL, onDragging);

  const updateMousePassthrough = (): void => {
    if (window.isDestroyed() || draggingWidget) {
      return;
    }
    const cursorPoint = screen.getCursorScreenPoint();
    const bounds = window.getBounds();
    const isOnWidget =
      timerStatus === 'running'
        ? isPointOnCapsuleWidget(bounds, cursorPoint)
        : isPointOnIdleWidget(bounds, cursorPoint);
    setMousePassthrough(!isOnWidget);
  };
  const mouseTrackingTimer = setInterval(updateMousePassthrough, MOUSE_TRACKING_INTERVAL_MS);

  window.on('closed', () => {
    clearInterval(mouseTrackingTimer);
    ipcMain.removeListener(RENDERER_READY_CHANNEL, onRendererReady);
    ipcMain.removeListener(TIMER_STATUS_CHANNEL, onTimerStatus);
    ipcMain.removeListener(DRAG_MOVE_CHANNEL, onDragMove);
    ipcMain.removeListener(DRAG_STATE_CHANNEL, onDragging);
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
    const doubleClickIntervalMs = readDoubleClickInterval();
    ipcMain.handle(ACCENT_REQUEST_CHANNEL, () => accentColor);
    ipcMain.handle(DOUBLE_CLICK_INTERVAL_CHANNEL, () => doubleClickIntervalMs);
    mainWindow = createMainWindow();
  });

  app.on('window-all-closed', () => {
    app.quit();
  });
}
