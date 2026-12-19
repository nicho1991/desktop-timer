export type TimerStatus = 'idle' | 'running';

export interface Timer {
  readonly status: TimerStatus;
  readonly startInstant: number | null;
  readonly pendingClickInstant: number | null;
}

export function idleTimer(): Timer {
  return { status: 'idle', startInstant: null, pendingClickInstant: null };
}

function settlePendingStart(timer: Timer, now: number, doubleClickIntervalMs: number): Timer {
  if (
    timer.status === 'idle' &&
    timer.pendingClickInstant !== null &&
    now - timer.pendingClickInstant >= doubleClickIntervalMs
  ) {
    return {
      status: 'running',
      startInstant: timer.pendingClickInstant,
      pendingClickInstant: null,
    };
  }

  return timer;
}

export function clickTimer(
  timer: Timer,
  clickInstant: number,
  doubleClickIntervalMs: number,
): Timer {
  const settled = settlePendingStart(timer, clickInstant, doubleClickIntervalMs);

  if (settled.status === 'running') {
    return settled;
  }

  if (settled.pendingClickInstant === null) {
    return { status: 'idle', startInstant: null, pendingClickInstant: clickInstant };
  }

  // A second click inside the double-click window cancels the pending Start.
  return idleTimer();
}

export function advanceTimer(timer: Timer, now: number, doubleClickIntervalMs: number): Timer {
  return settlePendingStart(timer, now, doubleClickIntervalMs);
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
