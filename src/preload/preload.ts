import { contextBridge, ipcRenderer } from 'electron';

import type { DesktopTimerBridge, IpcChannels } from '../shared/bridge';
import type { WidgetMove } from '../shared/geometry';
import type { TimerStatus } from '../shared/timer';

// A sandboxed preload script cannot require local modules, so the main process
// passes the shared IPC channel names through to it as an argument.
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
    dragMove: readChannel(record, 'dragMove'),
    dragging: readChannel(record, 'dragging'),
    pressActive: readChannel(record, 'pressActive'),
  };
}

function isAccentColor(value: unknown): value is string {
  return typeof value === 'string' && ACCENT_COLOR_PATTERN.test(value);
}

function isDoubleClickInterval(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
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
  moveWidgetBy: (move: WidgetMove): void => {
    ipcRenderer.send(channels.dragMove, { dx: move.dx, dy: move.dy });
  },
  setDragging: (isDragging: boolean): void => {
    ipcRenderer.send(channels.dragging, isDragging);
  },
  setPressActive: (isActive: boolean): void => {
    ipcRenderer.send(channels.pressActive, isActive);
  },
};

contextBridge.exposeInMainWorld('desktopTimer', bridge);
