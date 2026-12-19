import {
  advanceTimer,
  cancelPress,
  dragWidget,
  elapsedMs,
  formatElapsed,
  idleTimer,
  pressWidget,
  releaseWidget,
  widgetState,
} from '../shared/timer.js';
import type { TimerStatus, WidgetPoint, WidgetState } from '../shared/timer.js';

const ACCENT_PATTERN = /^#[0-9a-f]{6}$/i;
const DEFAULT_DOUBLE_CLICK_INTERVAL_MS = 400;
const TICK_INTERVAL_MS = 1000;

const widgetElement = document.querySelector<HTMLButtonElement>('#widget');
const elapsedLookup = document.querySelector<HTMLElement>('#elapsed');

if (widgetElement === null || elapsedLookup === null) {
  throw new Error('The Widget renderer document is missing its elements');
}

const widget: HTMLButtonElement = widgetElement;
const elapsedElement: HTMLElement = elapsedLookup;

let state: WidgetState = widgetState(idleTimer());
let doubleClickIntervalMs = DEFAULT_DOUBLE_CLICK_INTERVAL_MS;
let startCheckTimeout: number | undefined;
let tickTimeout: number | undefined;
let pressedPointerId: number | null = null;

function applyAccentColor(accentColor: string): void {
  if (ACCENT_PATTERN.test(accentColor)) {
    document.documentElement.style.setProperty('--accent', accentColor);
  }
}

function notifyStatus(status: TimerStatus): void {
  window.desktopTimer.setTimerStatus(status);
}

function render(now: number): void {
  widget.dataset['state'] = state.timer.status;
  widget.setAttribute('aria-label', state.timer.status === 'running' ? 'Running' : 'Start');
  elapsedElement.textContent =
    state.timer.status === 'running' ? formatElapsed(elapsedMs(state.timer, now)) : '';
}

function clearScheduledWork(): void {
  if (startCheckTimeout !== undefined) {
    window.clearTimeout(startCheckTimeout);
    startCheckTimeout = undefined;
  }
  if (tickTimeout !== undefined) {
    window.clearTimeout(tickTimeout);
    tickTimeout = undefined;
  }
}

function schedule(): void {
  clearScheduledWork();
  const now = Date.now();

  // A pending click can be settled while Running too (it closes the Reset
  // window), so the start check is scheduled alongside the Elapsed tick.
  if (state.timer.pendingClickInstant !== null) {
    const delay = Math.max(0, state.timer.pendingClickInstant + doubleClickIntervalMs - now);
    startCheckTimeout = window.setTimeout(() => {
      startCheckTimeout = undefined;
      updateFromClock();
    }, delay);
  }

  if (state.timer.status === 'running') {
    const elapsed = elapsedMs(state.timer, now);
    const remainder = elapsed % TICK_INTERVAL_MS;
    const delay = remainder === 0 ? TICK_INTERVAL_MS : TICK_INTERVAL_MS - remainder;
    tickTimeout = window.setTimeout(() => {
      tickTimeout = undefined;
      updateFromClock();
    }, delay);
  }
}

function commit(next: WidgetState, now: number): void {
  const previousStatus = state.timer.status;
  state = next;
  if (state.timer.status !== previousStatus) {
    notifyStatus(state.timer.status);
  }
  render(now);
  schedule();
}

function updateFromClock(): void {
  const now = Date.now();
  commit(
    {
      timer: advanceTimer(state.timer, now, doubleClickIntervalMs),
      press: state.press,
    },
    now,
  );
}

function pointerPoint(event: PointerEvent): WidgetPoint {
  return { x: event.screenX, y: event.screenY };
}

// Dragging is driven by pointer events plus the bridge rather than a CSS
// app-region drag, so presses still reach the gesture logic.
widget.addEventListener('pointerdown', (event: PointerEvent) => {
  if (event.button !== 0) {
    return;
  }
  if (state.press?.isDragging === true) {
    window.desktopTimer.setDragging(false);
  }
  pressedPointerId = event.pointerId;
  try {
    widget.setPointerCapture(event.pointerId);
  } catch {
    // The window-level listeners still see pointer events without capture.
  }
  // A press that never saw its release (for example one released over the
  // click-through margin) is dropped rather than left stuck in place.
  state = pressWidget(cancelPress(state), Date.now(), pointerPoint(event));
});

window.addEventListener('pointermove', (event: PointerEvent) => {
  const press = state.press;
  if (pressedPointerId !== event.pointerId || press === null) {
    return;
  }
  const dragged = dragWidget(state, Date.now(), pointerPoint(event), doubleClickIntervalMs);
  state = dragged.state;

  if (dragged.state.press?.isDragging === true && !press.isDragging) {
    window.desktopTimer.setDragging(true);
  }
  if (dragged.move !== null) {
    window.desktopTimer.moveWidgetBy(dragged.move);
  }
});

function endPress(event: PointerEvent, isCancelled: boolean): void {
  if (pressedPointerId !== event.pointerId || state.press === null) {
    return;
  }
  const wasDragging = state.press.isDragging;
  pressedPointerId = null;
  const now = Date.now();
  const next = isCancelled
    ? cancelPress(state)
    : releaseWidget(state, now, doubleClickIntervalMs).state;

  if (wasDragging) {
    window.desktopTimer.setDragging(false);
  }
  commit(next, now);
}

window.addEventListener('pointerup', (event: PointerEvent) => {
  endPress(event, false);
});

window.addEventListener('pointercancel', (event: PointerEvent) => {
  endPress(event, true);
});

async function initialise(): Promise<void> {
  try {
    const accentColor = await window.desktopTimer.getAccentColor();
    applyAccentColor(accentColor);
  } catch {
    // Keep the CSS fallback Accent from renderer.css.
  }

  try {
    const interval = await window.desktopTimer.getDoubleClickInterval();
    if (Number.isFinite(interval) && interval > 0) {
      doubleClickIntervalMs = interval;
    }
  } catch {
    // Keep the default double-click interval.
  }

  render(Date.now());
  window.desktopTimer.notifyReady();
}

void initialise();
