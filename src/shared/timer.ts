export type TimerStatus = 'idle' | 'running';

export interface Timer {
  readonly status: TimerStatus;
  readonly startInstant: number | null;
  readonly pendingClickInstant: number | null;
  readonly pressedInstant: number | null;
}

export function idleTimer(): Timer {
  return { status: 'idle', startInstant: null, pendingClickInstant: null, pressedInstant: null };
}

function settlePendingClick(timer: Timer, now: number, doubleClickIntervalMs: number): Timer {
  if (
    timer.pendingClickInstant === null ||
    now - timer.pendingClickInstant < doubleClickIntervalMs
  ) {
    return timer;
  }

  if (timer.status === 'idle') {
    return {
      ...timer,
      status: 'running',
      startInstant: timer.pendingClickInstant,
      pendingClickInstant: null,
    };
  }

  return { ...timer, pendingClickInstant: null };
}

export function clickTimer(
  timer: Timer,
  clickInstant: number,
  doubleClickIntervalMs: number,
): Timer {
  const settled = settlePendingClick(timer, clickInstant, doubleClickIntervalMs);

  if (settled.status === 'idle') {
    if (settled.pendingClickInstant === null) {
      return { ...settled, pendingClickInstant: clickInstant };
    }

    // A second click inside the double-click window cancels the pending Start.
    return idleTimer();
  }

  if (settled.pendingClickInstant === null) {
    return { ...settled, pendingClickInstant: clickInstant };
  }

  // A double-click while Running performs Reset.
  return idleTimer();
}

export function pressTimer(
  timer: Timer,
  pressInstant: number,
  doubleClickIntervalMs: number,
): Timer {
  const settled = settlePendingClick(timer, pressInstant, doubleClickIntervalMs);
  return { ...settled, pressedInstant: pressInstant };
}

export function releaseTimer(
  timer: Timer,
  releaseInstant: number,
  doubleClickIntervalMs: number,
): Timer {
  const settled = settlePendingClick(timer, releaseInstant, doubleClickIntervalMs);

  if (settled.pressedInstant === null) {
    return settled;
  }

  const pressDuration = releaseInstant - settled.pressedInstant;
  const released: Timer = { ...settled, pressedInstant: null };

  // A press-and-hold without moving is not a click.
  if (pressDuration >= doubleClickIntervalMs) {
    return released;
  }

  return clickTimer(released, releaseInstant, doubleClickIntervalMs);
}

export function advanceTimer(timer: Timer, now: number, doubleClickIntervalMs: number): Timer {
  return settlePendingClick(timer, now, doubleClickIntervalMs);
}

export function elapsedMs(timer: Timer, now: number): number {
  if (timer.status !== 'running' || timer.startInstant === null) {
    return 0;
  }

  return Math.max(0, now - timer.startInstant);
}

export function formatElapsed(elapsed: number): string {
  const totalSeconds = Math.max(0, Math.floor(elapsed / 1_000));
  const hours = Math.floor(totalSeconds / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  const seconds = totalSeconds % 60;

  return `${String(hours)}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
