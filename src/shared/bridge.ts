import type { TimerStatus } from './timer';

export interface DesktopTimerBridge {
  getAccentColor(): Promise<string>;
  getDoubleClickInterval(): Promise<number>;
  notifyReady(): void;
  setTimerStatus(status: TimerStatus): void;
}
