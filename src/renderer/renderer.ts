import {
  advanceTimer,
  elapsedMs,
  formatElapsed,
  idleTimer,
  pressTimer,
  releaseTimer,
} from '../shared/timer.js';
import type { Timer, TimerStatus } from '../shared/timer.js';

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

let timer: Timer = idleTimer();
let doubleClickIntervalMs = DEFAULT_DOUBLE_CLICK_INTERVAL_MS;
let startCheckTimeout: number | undefined;
let tickTimeout: number | undefined;

function applyAccentColor(accentColor: string): void {
  if (ACCENT_PATTERN.test(accentColor)) {
    document.documentElement.style.setProperty('--accent', accentColor);
  }
}

function notifyStatus(status: TimerStatus): void {
  window.desktopTimer.setTimerStatus(status);
}

function render(now: number): void {
  widget.dataset['state'] = timer.status;
  widget.setAttribute('aria-label', timer.status === 'running' ? 'Running' : 'Start');
  elapsedElement.textContent =
    timer.status === 'running' ? formatElapsed(elapsedMs(timer, now)) : '';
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

  if (timer.pendingClickInstant !== null) {
    const delay = Math.max(0, timer.pendingClickInstant + doubleClickIntervalMs - now);
    startCheckTimeout = window.setTimeout(() => {
      startCheckTimeout = undefined;
      updateFromClock();
    }, delay);
  }

  if (timer.status === 'running') {
    const elapsed = elapsedMs(timer, now);
    const remainder = elapsed % TICK_INTERVAL_MS;
    const delay = remainder === 0 ? TICK_INTERVAL_MS : TICK_INTERVAL_MS - remainder;
    tickTimeout = window.setTimeout(() => {
      tickTimeout = undefined;
      updateFromClock();
    }, delay);
  }
}

type TimerGesture = (timer: Timer, instant: number, doubleClickIntervalMs: number) => Timer;

function handleTimerEvent(gesture: TimerGesture): void {
  const now = Date.now();
  const previousStatus = timer.status;
  timer = gesture(timer, now, doubleClickIntervalMs);
  if (timer.status !== previousStatus) {
    notifyStatus(timer.status);
  }
  render(now);
  schedule();
}

function updateFromClock(): void {
  handleTimerEvent(advanceTimer);
}

widget.addEventListener('pointerdown', (event) => {
  if (event.button !== 0) {
    return;
  }
  handleTimerEvent(pressTimer);
});

widget.addEventListener('pointerup', (event) => {
  if (event.button !== 0) {
    return;
  }
  handleTimerEvent(releaseTimer);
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
