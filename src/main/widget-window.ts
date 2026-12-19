import { app, BrowserWindow, ipcMain, screen } from 'electron';
import type { IpcMainEvent } from 'electron';
import path from 'node:path';

import appConfig from '../shared/app-config.json';
import { IPC_CHANNELS } from '../shared/bridge';
import { parseWidgetMove } from '../shared/geometry';
import type { Point } from '../shared/geometry';
import type { TimerStatus } from '../shared/timer';
import { attachMousePassthrough } from './mouse-passthrough';
import { resolveLaunchPosition, windowBoundsAroundAnchor, windowPosition } from './position';
import type { Display, Displays } from './position';
import { rememberPosition } from './position-store';
import { capsuleWidgetSize, idleWidgetSize, resizeAroundAnchor } from './widget-geometry';

function toDisplay(display: Electron.Display): Display {
  return { bounds: display.bounds, workArea: display.workArea };
}

/** Creates the frameless, transparent window that hosts the Widget. */
export function createWidgetWindow(rememberedPosition: Point | null): BrowserWindow {
  const size = idleWidgetSize();
  const displays: Displays = {
    primary: toDisplay(screen.getPrimaryDisplay()),
    connected: screen.getAllDisplays().map(toDisplay),
  };
  const bounds = windowBoundsAroundAnchor(
    resolveLaunchPosition(rememberedPosition, displays),
    size,
  );

  const browserWindow = new BrowserWindow({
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
      // Sandboxed preload scripts cannot require shared modules, so the shared
      // IPC channel names travel to the preload script as an argument.
      additionalArguments: [`--desktop-timer-ipc=${JSON.stringify(IPC_CHANNELS)}`],
    },
  });

  browserWindow.setMenuBarVisibility(false);
  browserWindow.setAlwaysOnTop(true);
  browserWindow.setSkipTaskbar(true);
  if (process.platform === 'darwin') {
    // `visibleOnFullScreen` is a macOS-only option; on Linux, staying in the
    // always-on-top layer is what keeps the Widget above fullscreen windows.
    browserWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  } else {
    browserWindow.setVisibleOnAllWorkspaces(true);
  }

  browserWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  browserWindow.webContents.on('will-navigate', (event) => {
    event.preventDefault();
  });

  let readyToShow = false;
  let rendererReady = false;
  let shown = false;
  let timerStatus: TimerStatus = 'idle';
  let draggingWidget = false;
  let pressActive = false;

  const detachMousePassthrough = attachMousePassthrough(browserWindow, () => ({
    timerStatus,
    isDragging: draggingWidget,
    isPressActive: pressActive,
  }));

  const showWhenReady = (): void => {
    if (shown || !readyToShow || !rendererReady) {
      return;
    }
    shown = true;
    browserWindow.showInactive();
  };

  const onRendererReady = (event: IpcMainEvent): void => {
    if (event.sender === browserWindow.webContents) {
      rendererReady = true;
      showWhenReady();
    }
  };

  const onTimerStatus = (event: IpcMainEvent, status: unknown): void => {
    if (event.sender !== browserWindow.webContents) {
      return;
    }
    if (status !== 'idle' && status !== 'running') {
      return;
    }
    if (status === timerStatus) {
      return;
    }
    timerStatus = status;
    const nextSize = status === 'running' ? capsuleWidgetSize() : idleWidgetSize();
    browserWindow.setBounds(resizeAroundAnchor(browserWindow.getBounds(), nextSize));
  };

  const onDragMove = (event: IpcMainEvent, move: unknown): void => {
    if (event.sender !== browserWindow.webContents) {
      return;
    }
    const delta = parseWidgetMove(move);
    if (delta === null || (delta.dx === 0 && delta.dy === 0)) {
      return;
    }
    const currentBounds = browserWindow.getBounds();
    browserWindow.setBounds({
      ...currentBounds,
      x: currentBounds.x + delta.dx,
      y: currentBounds.y + delta.dy,
    });
  };

  const onDragging = (event: IpcMainEvent, isDragging: unknown): void => {
    if (event.sender !== browserWindow.webContents || typeof isDragging !== 'boolean') {
      return;
    }
    draggingWidget = isDragging;
    if (!draggingWidget) {
      // The Drag has ended, so the Widget now sits at the Position to restore
      // on the next launch.
      rememberPosition(windowPosition(browserWindow.getBounds()));
    }
  };

  const onPressActive = (event: IpcMainEvent, isActive: unknown): void => {
    if (event.sender !== browserWindow.webContents || typeof isActive !== 'boolean') {
      return;
    }
    pressActive = isActive;
  };

  browserWindow.once('ready-to-show', () => {
    readyToShow = true;
    showWhenReady();
  });
  ipcMain.on(IPC_CHANNELS.rendererReady, onRendererReady);
  ipcMain.on(IPC_CHANNELS.timerStatus, onTimerStatus);
  ipcMain.on(IPC_CHANNELS.dragMove, onDragMove);
  ipcMain.on(IPC_CHANNELS.dragging, onDragging);
  ipcMain.on(IPC_CHANNELS.pressActive, onPressActive);

  browserWindow.on('closed', () => {
    detachMousePassthrough();
    ipcMain.removeListener(IPC_CHANNELS.rendererReady, onRendererReady);
    ipcMain.removeListener(IPC_CHANNELS.timerStatus, onTimerStatus);
    ipcMain.removeListener(IPC_CHANNELS.dragMove, onDragMove);
    ipcMain.removeListener(IPC_CHANNELS.dragging, onDragging);
    ipcMain.removeListener(IPC_CHANNELS.pressActive, onPressActive);
  });

  browserWindow
    .loadFile(path.join(__dirname, '..', 'renderer', 'index.html'))
    .catch((error: unknown) => {
      console.error('Failed to load the Widget renderer', error);
      app.quit();
    });

  return browserWindow;
}
