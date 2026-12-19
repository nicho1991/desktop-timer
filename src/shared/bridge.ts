import type { WidgetMove } from './geometry';
import type { TimerStatus } from './timer';

export const IPC_CHANNELS = {
  accentColor: 'accent-color:get',
  doubleClickInterval: 'double-click-interval:get',
  rendererReady: 'renderer:ready',
  timerStatus: 'timer:status',
  dragMove: 'widget:drag-move',
  dragging: 'widget:dragging',
  pressActive: 'widget:press-active',
} as const;

export type IpcChannels = {
  readonly [Name in keyof typeof IPC_CHANNELS]: string;
};

export interface DesktopTimerBridge {
  getAccentColor(): Promise<string>;
  getDoubleClickInterval(): Promise<number>;
  notifyReady(): void;
  setTimerStatus(status: TimerStatus): void;
  moveWidgetBy(move: WidgetMove): void;
  setDragging(isDragging: boolean): void;
  setPressActive(isActive: boolean): void;
}
