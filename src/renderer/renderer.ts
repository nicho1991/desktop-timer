import { DEFAULT_ACCENT_COLOR, DEFAULT_DOUBLE_CLICK_INTERVAL_MS } from '../shared/defaults.js';
import type { Point } from '../shared/geometry.js';
import type { PointerInput } from '../shared/pointer-input.js';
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
import type { TimerStatus, WidgetState } from '../shared/timer.js';

const TICK_INTERVAL_MS = 1000;

const widgetElement = document.querySelector<HTMLButtonElement>('#widget');
const elapsedLookup = document.querySelector<HTMLElement>('#elapsed');

if (widgetElement === null || elapsedLookup === null) {
  throw new Error('The Widget renderer document is missing its elements');
}

const widget: HTMLButtonElement = widgetElement;
const elapsedElement: HTMLElement = elapsedLookup;

// The default Accent applies until the KDE Accent arrives from the main process.
document.documentElement.style.setProperty('--accent', DEFAULT_ACCENT_COLOR);

let state: WidgetState = widgetState(idleTimer());
let doubleClickIntervalMs = DEFAULT_DOUBLE_CLICK_INTERVAL_MS;
let pendingClickTimeout: number | undefined;
let tickTimeout: number | undefined;
let pressedPointerId: number | null = null;

const HOVERED_ATTRIBUTE = 'data-hovered';

function applyAccentColor(accentColor: string): void {
  document.documentElement.style.setProperty('--accent', accentColor);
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
  if (pendingClickTimeout !== undefined) {
    window.clearTimeout(pendingClickTimeout);
    pendingClickTimeout = undefined;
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
  // window), so the pending-click check is scheduled alongside the Elapsed tick.
  if (state.timer.pendingClickInstant !== null) {
    const delay = Math.max(0, state.timer.pendingClickInstant + doubleClickIntervalMs - now);
    pendingClickTimeout = window.setTimeout(() => {
      pendingClickTimeout = undefined;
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

function pointerPoint(event: PointerInput): Point {
  return { x: event.screenX, y: event.screenY };
}

// Pointer input arrives from the click-through-safe input window, so the
// gesture logic is driven by forwarded events rather than DOM pointer events.
function handlePointerDown(event: PointerInput): void {
  if (event.button !== 0) {
    return;
  }
  if (state.press?.isDragging === true) {
    window.desktopTimer.setDragging(false);
  }
  pressedPointerId = event.pointerId;
  // A press that never saw its release is dropped rather than left stuck in
  // place.
  state = pressWidget(cancelPress(state), Date.now(), pointerPoint(event));
}

function handlePointerMove(event: PointerInput): void {
  const press = state.press;
  if (pressedPointerId !== event.pointerId || press === null) {
    return;
  }
  const dragged = dragWidget(state, pointerPoint(event));
  state = dragged.state;

  if (dragged.state.press?.isDragging === true && !press.isDragging) {
    window.desktopTimer.setDragging(true);
  }
  if (dragged.move !== null) {
    window.desktopTimer.moveWidgetBy(dragged.move);
  }
}

function handlePressEnd(event: PointerInput, isCancelled: boolean): void {
  if (pressedPointerId !== event.pointerId || state.press === null) {
    return;
  }
  const wasDragging = state.press.isDragging;
  pressedPointerId = null;
  const now = Date.now();
  const next = isCancelled ? cancelPress(state) : releaseWidget(state, now, doubleClickIntervalMs);

  if (wasDragging) {
    window.desktopTimer.setDragging(false);
  }
  commit(next, now);
}

window.desktopTimer.onPointerInput((event: PointerInput) => {
  switch (event.kind) {
    case 'down':
      handlePointerDown(event);
      break;
    case 'move':
      handlePointerMove(event);
      break;
    case 'up':
      handlePressEnd(event, false);
      break;
    case 'cancel':
      handlePressEnd(event, true);
      break;
    case 'enter':
      widget.setAttribute(HOVERED_ATTRIBUTE, 'true');
      break;
    case 'leave':
      widget.removeAttribute(HOVERED_ATTRIBUTE);
      break;
  }
});

async function initialise(): Promise<void> {
  try {
    applyAccentColor(await window.desktopTimer.getAccentColor());
  } catch {
    // Keep the default Accent.
  }

  try {
    doubleClickIntervalMs = await window.desktopTimer.getDoubleClickInterval();
  } catch {
    // Keep the default double-click interval.
  }

  render(Date.now());
  window.desktopTimer.notifyReady();
}

void initialise();
