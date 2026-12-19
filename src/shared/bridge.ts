import type { TimerStatus, WidgetMove } from './timer';

export interface DesktopTimerBridge {
  getAccentColor(): Promise<string>;
  getDoubleClickInterval(): Promise<number>;
  notifyReady(): void;
  setTimerStatus(status: TimerStatus): void;
  moveWidgetBy(move: WidgetMove): void;
  setDragging(isDragging: boolean): void;
}
