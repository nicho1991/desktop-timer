export interface DesktopTimerBridge {
  getAccentColor(): Promise<string>;
  notifyReady(): void;
}
