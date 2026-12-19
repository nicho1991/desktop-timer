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

export interface WidgetPoint {
  readonly x: number;
  readonly y: number;
}

export interface WidgetMove {
  readonly dx: number;
  readonly dy: number;
}

export interface WidgetPress {
  readonly pressInstant: number;
  readonly lastPoint: WidgetPoint;
  readonly isDragging: boolean;
}

export interface WidgetState {
  readonly timer: Timer;
  readonly press: WidgetPress | null;
}

export interface WidgetReleaseOutcome {
  readonly state: WidgetState;
  readonly isClick: boolean;
}

export interface WidgetDragOutcome {
  readonly state: WidgetState;
  readonly move: WidgetMove | null;
}

export function widgetState(timer: Timer): WidgetState {
  return { timer, press: null };
}

export function pressWidget(
  state: WidgetState,
  pressInstant: number,
  point: WidgetPoint,
): WidgetState {
  return {
    timer: state.timer,
    press: { pressInstant, lastPoint: point, isDragging: false },
  };
}

function isWithinHold(press: WidgetPress, now: number, doubleClickIntervalMs: number): boolean {
  return now - press.pressInstant < doubleClickIntervalMs;
}

export function dragWidget(
  state: WidgetState,
  now: number,
  point: WidgetPoint,
  doubleClickIntervalMs: number,
): WidgetDragOutcome {
  const press = state.press;
  if (press === null) {
    return { state, move: null };
  }

  if (!press.isDragging && isWithinHold(press, now, doubleClickIntervalMs)) {
    // Pointer movement before the press is held never moves the Widget; the
    // latest point is kept so the drag does not jump when the hold lands.
    return {
      state: { timer: state.timer, press: { ...press, lastPoint: point } },
      move: null,
    };
  }

  const move: WidgetMove = {
    dx: point.x - press.lastPoint.x,
    dy: point.y - press.lastPoint.y,
  };
  const dragging: WidgetPress = { ...press, lastPoint: point, isDragging: true };

  return {
    state: { timer: state.timer, press: dragging },
    move: move.dx === 0 && move.dy === 0 ? null : move,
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
): WidgetReleaseOutcome {
  const press = state.press;
  if (press === null) {
    return { state, isClick: false };
  }

  const isClick = !press.isDragging && isWithinHold(press, now, doubleClickIntervalMs);

  return {
    state: {
      timer: isClick ? clickTimer(state.timer, now, doubleClickIntervalMs) : state.timer,
      press: null,
    },
    isClick,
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
