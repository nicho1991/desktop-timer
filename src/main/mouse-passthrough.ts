import { screen } from 'electron';
import type { BrowserWindow } from 'electron';

import { isPointOnCapsuleWidget, isPointOnIdleWidget } from './widget-geometry';
import type { TimerStatus } from '../shared/timer';

export const MOUSE_TRACKING_INTERVAL_MS = 10;

export interface MousePassthroughState {
  readonly timerStatus: TimerStatus;
  readonly isDragging: boolean;
  readonly isPressActive: boolean;
}

/**
 * Makes the transparent padding around the visible Widget click-through while
 * the visible Widget receives pointer input.
 *
 * On Linux, Electron offers no mouse-event forwarding while a window ignores
 * mouse events, and a window shape (`setShape`) clips drawing as well as input,
 * which would cut off the Widget's shadow. Polling the cursor is therefore the
 * supported way to switch click-through on and off; the interval is kept short
 * to bound the lag, and an active press or Drag keeps receiving pointer events
 * so a release is never lost outside the shape.
 */
export function attachMousePassthrough(
  window: BrowserWindow,
  readState: () => MousePassthroughState,
): () => void {
  let ignoresMouseEvents = true;

  const setIgnoreMouseEvents = (shouldIgnore: boolean): void => {
    if (shouldIgnore === ignoresMouseEvents) {
      return;
    }
    ignoresMouseEvents = shouldIgnore;
    window.setIgnoreMouseEvents(shouldIgnore);
  };

  // The transparent margin starts click-through; only the visible Widget
  // receives pointer input.
  window.setIgnoreMouseEvents(true);

  const update = (): void => {
    if (window.isDestroyed()) {
      return;
    }

    const state = readState();
    if (state.isDragging || state.isPressActive) {
      setIgnoreMouseEvents(false);
      return;
    }

    const bounds = window.getBounds();
    const cursorPoint = screen.getCursorScreenPoint();
    const isOnWidget =
      state.timerStatus === 'running'
        ? isPointOnCapsuleWidget(bounds, cursorPoint)
        : isPointOnIdleWidget(bounds, cursorPoint);
    setIgnoreMouseEvents(!isOnWidget);
  };

  const timer = setInterval(update, MOUSE_TRACKING_INTERVAL_MS);

  return () => {
    clearInterval(timer);
  };
}
