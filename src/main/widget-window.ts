import { app, BrowserWindow, ipcMain, screen } from 'electron';
import type { BrowserWindowConstructorOptions, IpcMainEvent } from 'electron';
import path from 'node:path';

import appConfig from '../shared/app-config.json';
import { IPC_CHANNELS } from '../shared/bridge';
import { parseWidgetMove } from '../shared/geometry';
import type { Point, Rectangle } from '../shared/geometry';
import { parsePointerInput } from '../shared/pointer-input';
import type { TimerStatus } from '../shared/timer';
import { resolveLaunchPosition, windowBoundsAroundAnchor, windowPosition } from './position';
import type { Display, Displays } from './position';
import { rememberPosition } from './position-store';
import {
  capsuleWidgetSize,
  idleWidgetSize,
  inputWindowBounds,
  resizeAroundAnchor,
  widgetShapeRects,
} from './widget-geometry';

const MENU_WIDTH = 112;
const MENU_HEIGHT = 40;
const MENU_GAP = 4;

export interface WidgetWindows {
  readonly visual: BrowserWindow;
  readonly input: BrowserWindow;
  show(): void;
}

function toDisplay(display: Electron.Display): Display {
  return { bounds: display.bounds, workArea: display.workArea };
}

function windowOptions(bounds: Rectangle): BrowserWindowConstructorOptions {
  return {
    ...bounds,
    title: appConfig.appName,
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
    // Electron 40's skipTaskbar is darwin/win32 only and KWin's X11
    // fullscreen layer covers a normal window, so on Linux a managed window
    // cannot meet the spec's taskbar, all-desktop, and fullscreen visibility
    // requirements. A non-focusable Linux window stops interacting with the
    // WM: it is unmanaged, so it stays above fullscreen windows, appears on
    // every desktop, and never enters the taskbar or window switcher.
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
      additionalArguments: [`--desktop-timer-ipc=${JSON.stringify(IPC_CHANNELS)}`],
    },
  };
}

function configureWindow(browserWindow: BrowserWindow): void {
  browserWindow.setMenuBarVisibility(false);
  browserWindow.setAlwaysOnTop(true);
  browserWindow.setSkipTaskbar(true);
  if (process.platform === 'darwin') {
    browserWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  } else {
    browserWindow.setVisibleOnAllWorkspaces(true);
  }
  browserWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  browserWindow.webContents.on('will-navigate', (event) => {
    event.preventDefault();
  });
}

/** Creates the visual Widget window together with its click-forwarding input window. */
export function createWidgetWindow(rememberedPosition: Point | null): WidgetWindows {
  const displays: Displays = {
    primary: toDisplay(screen.getPrimaryDisplay()),
    connected: screen.getAllDisplays().map(toDisplay),
  };
  const visualBounds = windowBoundsAroundAnchor(
    resolveLaunchPosition(rememberedPosition, displays),
    idleWidgetSize(),
  );

  const visual = new BrowserWindow(windowOptions(visualBounds));
  const input = new BrowserWindow(windowOptions(inputWindowBounds(visualBounds, 'idle')));
  configureWindow(visual);
  configureWindow(input);
  visual.setIgnoreMouseEvents(true);

  let readyToShow = false;
  let rendererReady = false;
  let inputReady = false;
  let shown = false;
  let timerStatus: TimerStatus = 'idle';

  let menuOpen = false;

  const syncInputWindow = (): void => {
    if (input.isDestroyed() || visual.isDestroyed()) {
      return;
    }
    const widgetBounds = inputWindowBounds(visual.getBounds(), timerStatus);
    if (!menuOpen) {
      input.setBounds(widgetBounds);
      input.setShape(widgetShapeRects(timerStatus));
      return;
    }
    const menuY = widgetBounds.height + MENU_GAP;
    input.setBounds({
      x: widgetBounds.x,
      y: widgetBounds.y,
      width: Math.max(widgetBounds.width, MENU_WIDTH),
      height: menuY + MENU_HEIGHT,
    });
    input.setShape([
      ...widgetShapeRects(timerStatus),
      { x: 0, y: menuY, width: MENU_WIDTH, height: MENU_HEIGHT },
    ]);
  };

  const sendMenuLayout = (): void => {
    if (input.isDestroyed()) {
      return;
    }
    const widgetBounds = inputWindowBounds(visual.getBounds(), timerStatus);
    input.webContents.send(
      IPC_CHANNELS.menuLayout,
      menuOpen
        ? { x: 0, y: widgetBounds.height + MENU_GAP, width: MENU_WIDTH, height: MENU_HEIGHT }
        : null,
    );
  };

  const closeContextMenu = (): void => {
    if (!menuOpen) {
      return;
    }
    menuOpen = false;
    syncInputWindow();
    sendMenuLayout();
  };

  syncInputWindow();

  const showWhenReady = (): void => {
    if (shown || !readyToShow || !rendererReady || !inputReady) {
      return;
    }
    shown = true;
    visual.showInactive();
    input.showInactive();
  };

  const onRendererReady = (event: IpcMainEvent): void => {
    if (event.sender === visual.webContents) {
      rendererReady = true;
      showWhenReady();
    }
  };

  const onTimerStatus = (event: IpcMainEvent, status: unknown): void => {
    if (event.sender !== visual.webContents) {
      return;
    }
    if (status !== 'idle' && status !== 'running') {
      return;
    }
    if (status === timerStatus) {
      return;
    }
    closeContextMenu();
    timerStatus = status;
    const nextSize = status === 'running' ? capsuleWidgetSize() : idleWidgetSize();
    visual.setBounds(resizeAroundAnchor(visual.getBounds(), nextSize));
    syncInputWindow();
  };

  const onDragMove = (event: IpcMainEvent, move: unknown): void => {
    if (event.sender !== visual.webContents) {
      return;
    }
    const delta = parseWidgetMove(move);
    if (delta === null || (delta.dx === 0 && delta.dy === 0)) {
      return;
    }
    const currentBounds = visual.getBounds();
    visual.setBounds({
      ...currentBounds,
      x: currentBounds.x + delta.dx,
      y: currentBounds.y + delta.dy,
    });
    syncInputWindow();
  };

  const onDragging = (event: IpcMainEvent, isDragging: unknown): void => {
    if (event.sender !== visual.webContents || typeof isDragging !== 'boolean') {
      return;
    }
    if (!isDragging) {
      rememberPosition(windowPosition(visual.getBounds()));
    }
  };

  const onPointerInput = (event: IpcMainEvent, payload: unknown): void => {
    if (event.sender !== input.webContents) {
      return;
    }
    const pointerInput = parsePointerInput(payload);
    if (pointerInput === null || visual.isDestroyed()) {
      return;
    }
    visual.webContents.send(IPC_CHANNELS.pointerInput, pointerInput);
  };

  const openContextMenu = (event: IpcMainEvent): void => {
    if (event.sender !== input.webContents) {
      return;
    }
    menuOpen = true;
    syncInputWindow();
    sendMenuLayout();
  };

  const onMenuClose = (event: IpcMainEvent): void => {
    if (event.sender !== input.webContents) {
      return;
    }
    closeContextMenu();
  };

  const onQuit = (event: IpcMainEvent): void => {
    if (event.sender !== input.webContents) {
      return;
    }
    app.quit();
  };

  visual.once('ready-to-show', () => {
    readyToShow = true;
    showWhenReady();
  });

  input.webContents.once('did-finish-load', () => {
    inputReady = true;
    showWhenReady();
  });

  ipcMain.on(IPC_CHANNELS.rendererReady, onRendererReady);
  ipcMain.on(IPC_CHANNELS.timerStatus, onTimerStatus);
  ipcMain.on(IPC_CHANNELS.dragMove, onDragMove);
  ipcMain.on(IPC_CHANNELS.dragging, onDragging);
  ipcMain.on(IPC_CHANNELS.pointerInput, onPointerInput);
  ipcMain.on(IPC_CHANNELS.contextMenu, openContextMenu);
  ipcMain.on(IPC_CHANNELS.menuClose, onMenuClose);
  ipcMain.on(IPC_CHANNELS.quit, onQuit);

  visual.on('closed', () => {
    ipcMain.removeListener(IPC_CHANNELS.rendererReady, onRendererReady);
    ipcMain.removeListener(IPC_CHANNELS.timerStatus, onTimerStatus);
    ipcMain.removeListener(IPC_CHANNELS.dragMove, onDragMove);
    ipcMain.removeListener(IPC_CHANNELS.dragging, onDragging);
    ipcMain.removeListener(IPC_CHANNELS.pointerInput, onPointerInput);
    ipcMain.removeListener(IPC_CHANNELS.contextMenu, openContextMenu);
    ipcMain.removeListener(IPC_CHANNELS.menuClose, onMenuClose);
    ipcMain.removeListener(IPC_CHANNELS.quit, onQuit);
    if (!input.isDestroyed()) {
      input.destroy();
    }
  });

  input.on('closed', () => {
    if (!visual.isDestroyed()) {
      visual.destroy();
    }
  });

  visual.loadFile(path.join(__dirname, '..', 'renderer', 'index.html')).catch((error: unknown) => {
    console.error('Failed to load the Widget renderer', error);
    app.quit();
  });
  input
    .loadFile(path.join(__dirname, '..', 'renderer', 'input', 'index.html'))
    .catch((error: unknown) => {
      console.error('Failed to load the Widget input renderer', error);
      app.quit();
    });

  return {
    visual,
    input,
    show(): void {
      if (!visual.isDestroyed()) {
        visual.showInactive();
      }
      if (!input.isDestroyed()) {
        input.showInactive();
      }
    },
  };
}
