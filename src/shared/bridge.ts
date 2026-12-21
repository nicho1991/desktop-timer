import type { WidgetMove } from './geometry';
import type { PointerInput } from './pointer-input';
import type { TimerStatus } from './timer';

export interface MenuLayout {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export const IPC_CHANNELS = {
  accentColor: 'accent-color:get',
  doubleClickInterval: 'double-click-interval:get',
  rendererReady: 'renderer:ready',
  timerStatus: 'timer:status',
  morphComplete: 'widget:morph-complete',
  dragMove: 'widget:drag-move',
  dragging: 'widget:dragging',
  pointerInput: 'widget:pointer-input',
  contextMenu: 'widget:context-menu',
  menuClose: 'widget:menu-close',
  menuLayout: 'widget:menu-layout',
  quit: 'widget:quit',
} as const;

export type IpcChannels = {
  readonly [Name in keyof typeof IPC_CHANNELS]: string;
};

export interface DesktopTimerBridge {
  getAccentColor(): Promise<string>;
  getDoubleClickInterval(): Promise<number>;
  notifyReady(): void;
  setTimerStatus(status: TimerStatus): void;
  notifyMorphComplete(): void;
  moveWidgetBy(move: WidgetMove): void;
  setDragging(isDragging: boolean): void;
  sendPointerInput(event: PointerInput): void;
  onPointerInput(listener: (event: PointerInput) => void): void;
  showContextMenu(): void;
  closeContextMenu(): void;
  requestQuit(): void;
  onMenuLayout(listener: (layout: MenuLayout | null) => void): void;
}
