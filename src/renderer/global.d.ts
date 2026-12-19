import type { DesktopTimerBridge } from '../shared/bridge';

declare global {
  interface Window {
    readonly desktopTimer: DesktopTimerBridge;
  }
}
