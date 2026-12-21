import {
  DEFAULT_ACCENT_COLOR,
  DEFAULT_DOUBLE_CLICK_INTERVAL_MS,
  MORPH_DURATION_MS,
} from '../shared/defaults.js';
import type { Point } from '../shared/geometry.js';
import type { PointerInput } from '../shared/pointer-input.js';
import {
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
const MORPH_FALLBACK_MS = MORPH_DURATION_MS + 150;
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

const widgetElement = document.querySelector<HTMLButtonElement>('#widget');
const elapsedLookup = document.querySelector<HTMLElement>('#elapsed');

if (widgetElement === null || elapsedLookup === null) {
  throw new Error('The Widget renderer document is missing its elements');
}

const widget: HTMLButtonElement = widgetElement;
const elapsedElement: HTMLElement = elapsedLookup;

document.documentElement.style.setProperty('--accent', DEFAULT_ACCENT_COLOR);
document.documentElement.style.setProperty('--morph-duration', `${String(MORPH_DURATION_MS)}ms`);

let state: WidgetState = widgetState(idleTimer());
let debounceIntervalMs = DEFAULT_DOUBLE_CLICK_INTERVAL_MS;
interface TimeoutRef {
  current: number | undefined;
}

const tickTimeout: TimeoutRef = { current: undefined };
const morphTimeout: TimeoutRef = { current: undefined };
let morphPending = false;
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

function clearTimeoutRef(timeout: TimeoutRef): void {
  if (timeout.current !== undefined) {
    window.clearTimeout(timeout.current);
    timeout.current = undefined;
  }
}

function finishMorph(): void {
  if (!morphPending) {
    return;
  }
  morphPending = false;
  clearTimeoutRef(morphTimeout);
  window.desktopTimer.notifyMorphComplete();
}

function cancelMorph(): void {
  morphPending = false;
  clearTimeoutRef(morphTimeout);
}

function startMorphToIdle(): void {
  cancelMorph();
  if (window.matchMedia(REDUCED_MOTION_QUERY).matches) {
    window.desktopTimer.notifyMorphComplete();
    return;
  }
  morphPending = true;
  morphTimeout.current = window.setTimeout(finishMorph, MORPH_FALLBACK_MS);
}

function schedule(): void {
  clearTimeoutRef(tickTimeout);

  if (state.timer.status !== 'running') {
    return;
  }

  const elapsed = elapsedMs(state.timer, Date.now());
  const remainder = elapsed % TICK_INTERVAL_MS;
  const delay = remainder === 0 ? TICK_INTERVAL_MS : TICK_INTERVAL_MS - remainder;
  tickTimeout.current = window.setTimeout(() => {
    tickTimeout.current = undefined;
    updateFromClock();
  }, delay);
}

function commit(next: WidgetState, now: number): void {
  const previousStatus = state.timer.status;
  state = next;
  if (state.timer.status !== previousStatus) {
    if (state.timer.status === 'running') {
      cancelMorph();
    }
    notifyStatus(state.timer.status);
    if (state.timer.status === 'idle') {
      startMorphToIdle();
    }
  }
  render(now);
  schedule();
}

function updateFromClock(): void {
  render(Date.now());
  schedule();
}

function pointerPoint(event: PointerInput): Point {
  return { x: event.screenX, y: event.screenY };
}

function handlePointerDown(event: PointerInput): void {
  if (event.button !== 0) {
    return;
  }
  if (state.press?.isDragging === true) {
    window.desktopTimer.setDragging(false);
  }
  pressedPointerId = event.pointerId;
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
  const next = isCancelled ? cancelPress(state) : releaseWidget(state, now, debounceIntervalMs);

  if (wasDragging) {
    window.desktopTimer.setDragging(false);
  }
  commit(next, now);
}

widget.addEventListener('transitionend', (event) => {
  if (morphPending && event.target === widget && event.propertyName === 'width') {
    finishMorph();
  }
});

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
    applyAccentColor(DEFAULT_ACCENT_COLOR);
  }

  try {
    debounceIntervalMs = await window.desktopTimer.getDoubleClickInterval();
  } catch {
    debounceIntervalMs = DEFAULT_DOUBLE_CLICK_INTERVAL_MS;
  }

  render(Date.now());
  window.desktopTimer.notifyReady();
}

void initialise();
