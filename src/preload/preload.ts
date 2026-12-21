import { contextBridge, ipcRenderer } from 'electron';

import type { DesktopTimerBridge, IpcChannels, MenuLayout } from '../shared/bridge';
import type { WidgetMove } from '../shared/geometry';
import type { PointerInput, PointerInputKind } from '../shared/pointer-input';
import type { TimerStatus } from '../shared/timer';

const CHANNELS_ARGUMENT_PREFIX = '--desktop-timer-ipc=';
const ACCENT_COLOR_PATTERN = /^#[0-9a-f]{6}$/i;

function readChannel(record: Record<string, unknown>, name: string): string {
  const value = record[name];
  if (typeof value !== 'string') {
    throw new Error(`The main process did not provide the ${name} IPC channel`);
  }
  return value;
}

function readIpcChannels(): IpcChannels {
  const argument = process.argv.find((candidate) => candidate.startsWith(CHANNELS_ARGUMENT_PREFIX));
  if (argument === undefined) {
    throw new Error('The main process did not provide the IPC channel names');
  }

  const parsed: unknown = JSON.parse(argument.slice(CHANNELS_ARGUMENT_PREFIX.length));
  if (typeof parsed !== 'object' || parsed === null) {
    throw new Error('The main process provided invalid IPC channel names');
  }

  const record = parsed as Record<string, unknown>;
  return {
    accentColor: readChannel(record, 'accentColor'),
    doubleClickInterval: readChannel(record, 'doubleClickInterval'),
    rendererReady: readChannel(record, 'rendererReady'),
    timerStatus: readChannel(record, 'timerStatus'),
    morphComplete: readChannel(record, 'morphComplete'),
    dragMove: readChannel(record, 'dragMove'),
    dragging: readChannel(record, 'dragging'),
    pointerInput: readChannel(record, 'pointerInput'),
    contextMenu: readChannel(record, 'contextMenu'),
    menuClose: readChannel(record, 'menuClose'),
    menuLayout: readChannel(record, 'menuLayout'),
    quit: readChannel(record, 'quit'),
  };
}

function isAccentColor(value: unknown): value is string {
  return typeof value === 'string' && ACCENT_COLOR_PATTERN.test(value);
}

function isDoubleClickInterval(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function isPointerInputKind(value: unknown): value is PointerInputKind {
  return (
    value === 'down' ||
    value === 'move' ||
    value === 'up' ||
    value === 'cancel' ||
    value === 'enter' ||
    value === 'leave'
  );
}

function parsePointerInput(value: unknown): PointerInput | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const record = value as Record<string, unknown>;
  const kind = record['kind'];
  const pointerId = record['pointerId'];
  const button = record['button'];
  const screenX = record['screenX'];
  const screenY = record['screenY'];
  if (
    !isPointerInputKind(kind) ||
    typeof pointerId !== 'number' ||
    typeof button !== 'number' ||
    typeof screenX !== 'number' ||
    typeof screenY !== 'number'
  ) {
    return null;
  }

  return { kind, pointerId, button, screenX, screenY };
}

function parseMenuLayout(value: unknown): MenuLayout | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const record = value as Record<string, unknown>;
  const x = record['x'];
  const y = record['y'];
  const width = record['width'];
  const height = record['height'];
  if (
    typeof x !== 'number' ||
    typeof y !== 'number' ||
    typeof width !== 'number' ||
    typeof height !== 'number'
  ) {
    return null;
  }

  return { x, y, width, height };
}

const channels = readIpcChannels();

const bridge: DesktopTimerBridge = {
  getAccentColor: async (): Promise<string> => {
    const accentColor: unknown = await ipcRenderer.invoke(channels.accentColor);
    if (!isAccentColor(accentColor)) {
      throw new Error('The main process returned an invalid Accent');
    }
    return accentColor;
  },
  getDoubleClickInterval: async (): Promise<number> => {
    const interval: unknown = await ipcRenderer.invoke(channels.doubleClickInterval);
    if (!isDoubleClickInterval(interval)) {
      throw new Error('The main process returned an invalid double-click interval');
    }
    return interval;
  },
  notifyReady: (): void => {
    ipcRenderer.send(channels.rendererReady);
  },
  setTimerStatus: (status: TimerStatus): void => {
    ipcRenderer.send(channels.timerStatus, status);
  },
  notifyMorphComplete: (): void => {
    ipcRenderer.send(channels.morphComplete);
  },
  moveWidgetBy: (move: WidgetMove): void => {
    ipcRenderer.send(channels.dragMove, { dx: move.dx, dy: move.dy });
  },
  setDragging: (isDragging: boolean): void => {
    ipcRenderer.send(channels.dragging, isDragging);
  },
  sendPointerInput: (event: PointerInput): void => {
    ipcRenderer.send(channels.pointerInput, {
      kind: event.kind,
      pointerId: event.pointerId,
      button: event.button,
      screenX: event.screenX,
      screenY: event.screenY,
    });
  },
  onPointerInput: (listener: (event: PointerInput) => void): void => {
    ipcRenderer.on(channels.pointerInput, (_event, payload: unknown) => {
      const pointerInput = parsePointerInput(payload);
      if (pointerInput !== null) {
        listener(pointerInput);
      }
    });
  },
  showContextMenu: (): void => {
    ipcRenderer.send(channels.contextMenu);
  },
  closeContextMenu: (): void => {
    ipcRenderer.send(channels.menuClose);
  },
  requestQuit: (): void => {
    ipcRenderer.send(channels.quit);
  },
  onMenuLayout: (listener: (layout: MenuLayout | null) => void): void => {
    ipcRenderer.on(channels.menuLayout, (_event, payload: unknown) => {
      listener(parseMenuLayout(payload));
    });
  },
};

contextBridge.exposeInMainWorld('desktopTimer', bridge);
