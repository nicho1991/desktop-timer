import type { Point, WidgetMove } from './geometry';

export type TimerStatus = 'idle' | 'running';

export interface Timer {
  readonly status: TimerStatus;
  readonly startInstant: number | null;
  readonly pendingClickInstant: number | null;
}

export function idleTimer(): Timer {
  return { status: 'idle', startInstant: null, pendingClickInstant: null };
}

export function advanceTimer(timer: Timer, now: number, doubleClickIntervalMs: number): Timer {
  if (
    timer.pendingClickInstant === null ||
    now - timer.pendingClickInstant < doubleClickIntervalMs
  ) {
    return timer;
  }

  if (timer.status === 'idle') {
    return {
      status: 'running',
      startInstant: timer.pendingClickInstant,
      pendingClickInstant: null,
    };
  }

  return { status: timer.status, startInstant: timer.startInstant, pendingClickInstant: null };
}

export function clickTimer(
  timer: Timer,
  clickInstant: number,
  doubleClickIntervalMs: number,
): Timer {
  const settled = advanceTimer(timer, clickInstant, doubleClickIntervalMs);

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

export interface WidgetPress {
  readonly pressInstant: number;
  readonly lastPoint: Point;
  readonly isDragging: boolean;
}

export interface WidgetState {
  readonly timer: Timer;
  readonly press: WidgetPress | null;
}

export interface WidgetDragOutcome {
  readonly state: WidgetState;
  readonly move: WidgetMove | null;
}

export function widgetState(timer: Timer): WidgetState {
  return { timer, press: null };
}

export function pressWidget(state: WidgetState, pressInstant: number, point: Point): WidgetState {
  return {
    timer: state.timer,
    press: { pressInstant, lastPoint: point, isDragging: false },
  };
}

export function dragWidget(state: WidgetState, point: Point): WidgetDragOutcome {
  const press = state.press;
  if (press === null) {
    return { state, move: null };
  }

  const move: WidgetMove = {
    dx: point.x - press.lastPoint.x,
    dy: point.y - press.lastPoint.y,
  };
  if (move.dx === 0 && move.dy === 0) {
    return { state, move: null };
  }

  return {
    state: {
      timer: state.timer,
      press: { ...press, lastPoint: point, isDragging: true },
    },
    move,
  };
}

export function cancelPress(state: WidgetState): WidgetState {
  if (state.press === null) {
    return state;
  }

  return { timer: state.timer, press: null };
}

export function releaseWidget(
  state: WidgetState,
  now: number,
  doubleClickIntervalMs: number,
): WidgetState {
  const press = state.press;
  if (press === null) {
    return state;
  }

  const released: WidgetState = { timer: state.timer, press: null };

  // A drag never counts as a click, however quickly the pointer moved.
  if (press.isDragging) {
    return released;
  }

  const heldMs = now - press.pressInstant;

  // A press-and-hold without moving is not a click.
  if (heldMs >= doubleClickIntervalMs) {
    return released;
  }

  // The click instant is the press instant, so Start measures from when the
  // click began rather than from the release or the end of the double-click
  // window.
  return {
    timer: clickTimer(state.timer, press.pressInstant, doubleClickIntervalMs),
    press: null,
  };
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
