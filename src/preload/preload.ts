import { contextBridge, ipcRenderer } from 'electron';

import type { DesktopTimerBridge } from '../shared/bridge';
import type { TimerStatus, WidgetMove } from '../shared/timer';

const ACCENT_REQUEST_CHANNEL = 'accent-color:get';
const DOUBLE_CLICK_INTERVAL_CHANNEL = 'double-click-interval:get';
const RENDERER_READY_CHANNEL = 'renderer:ready';
const TIMER_STATUS_CHANNEL = 'timer:status';
const DRAG_MOVE_CHANNEL = 'widget:drag-move';
const DRAG_STATE_CHANNEL = 'widget:dragging';

const bridge: DesktopTimerBridge = {
  getAccentColor: async (): Promise<string> => {
    const accentColor: unknown = await ipcRenderer.invoke(ACCENT_REQUEST_CHANNEL);
    if (typeof accentColor !== 'string') {
      throw new Error('The main process returned an invalid Accent');
    }
    return accentColor;
  },
  getDoubleClickInterval: async (): Promise<number> => {
    const interval: unknown = await ipcRenderer.invoke(DOUBLE_CLICK_INTERVAL_CHANNEL);
    if (typeof interval !== 'number' || !Number.isInteger(interval) || interval <= 0) {
      throw new Error('The main process returned an invalid double-click interval');
    }
    return interval;
  },
  notifyReady: (): void => {
    ipcRenderer.send(RENDERER_READY_CHANNEL);
  },
  setTimerStatus: (status: TimerStatus): void => {
    ipcRenderer.send(TIMER_STATUS_CHANNEL, status);
  },
  moveWidgetBy: (move: WidgetMove): void => {
    ipcRenderer.send(DRAG_MOVE_CHANNEL, { dx: move.dx, dy: move.dy });
  },
  setDragging: (isDragging: boolean): void => {
    ipcRenderer.send(DRAG_STATE_CHANNEL, isDragging);
  },
};

contextBridge.exposeInMainWorld('desktopTimer', bridge);
