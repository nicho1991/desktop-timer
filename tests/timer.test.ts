import { describe, expect, it } from 'vitest';

import {
  cancelPress,
  clickTimer,
  dragWidget,
  elapsedMs,
  formatElapsed,
  idleTimer,
  pressWidget,
  releaseWidget,
  widgetState,
} from '../src/shared/timer';
import type { Timer, WidgetState } from '../src/shared/timer';

const INTERVAL = 400;
const POINT = { x: 100, y: 200 };

function click(state: WidgetState, pressInstant: number, interval = INTERVAL): WidgetState {
  const pressed = pressWidget(state, pressInstant, POINT);
  return releaseWidget(pressed, pressInstant + 10, interval);
}

function startedAt(pressInstant: number, interval = INTERVAL): WidgetState {
  return click(widgetState(idleTimer()), pressInstant, interval);
}

describe('idleTimer', () => {
  it('starts Idle with no Start instant and no Debounce', () => {
    expect(idleTimer()).toEqual({
      status: 'idle',
      startInstant: null,
      debounceUntil: null,
    });
  });

  it('reports Elapsed as zero while Idle regardless of the clock', () => {
    const timer = idleTimer();

    expect(elapsedMs(timer, 1_000_000)).toBe(0);
    expect(formatElapsed(elapsedMs(timer, 1_000_000))).toBe('0:00:00');
  });
});

describe('clickTimer', () => {
  it('performs Start immediately on a single Idle click and records the press instant', () => {
    const timer = clickTimer(idleTimer(), 1_000, 1_010, INTERVAL);

    expect(timer).toEqual({
      status: 'running',
      startInstant: 1_000,
      debounceUntil: 1_410,
    });
    expect(elapsedMs(timer, 1_010)).toBe(10);
    expect(elapsedMs(timer, 2_000)).toBe(1_000);
  });

  it('performs Reset immediately on a single Running click', () => {
    const running = clickTimer(idleTimer(), 1_000, 1_010, INTERVAL);
    const reset = clickTimer(running, 5_000, 5_010, INTERVAL);

    expect(reset).toEqual({
      status: 'idle',
      startInstant: null,
      debounceUntil: 5_410,
    });
    expect(elapsedMs(reset, 10_000)).toBe(0);
  });

  it('ignores a click completed within the Debounce after Start without extending it', () => {
    const running = clickTimer(idleTimer(), 1_000, 1_010, INTERVAL);
    const ignored = clickTimer(running, 1_200, 1_400, INTERVAL);

    expect(ignored).toBe(running);
    expect(ignored.debounceUntil).toBe(1_410);
    expect(ignored.status).toBe('running');
    expect(ignored.startInstant).toBe(1_000);
  });

  it('accepts a click completed exactly at the end of the Debounce', () => {
    const running = clickTimer(idleTimer(), 1_000, 1_010, INTERVAL);
    const reset = clickTimer(running, 1_400, 1_410, INTERVAL);

    expect(reset.status).toBe('idle');
    expect(reset.startInstant).toBeNull();
    expect(reset.debounceUntil).toBe(1_810);
  });

  it('ignores a click completed within the Debounce after Reset without extending it', () => {
    const running = clickTimer(idleTimer(), 1_000, 1_010, INTERVAL);
    const reset = clickTimer(running, 5_000, 5_010, INTERVAL);
    const ignored = clickTimer(reset, 5_200, 5_400, INTERVAL);

    expect(ignored).toBe(reset);
    expect(ignored.status).toBe('idle');
    expect(ignored.debounceUntil).toBe(5_410);
  });

  it('accepts a click after the Debounce even if a prior click was ignored', () => {
    const running = clickTimer(idleTimer(), 1_000, 1_010, INTERVAL);
    const ignored = clickTimer(running, 1_200, 1_300, INTERVAL);
    const reset = clickTimer(ignored, 1_410, 1_420, INTERVAL);

    expect(reset.status).toBe('idle');
    expect(reset.debounceUntil).toBe(1_820);
  });
});

describe('single-click gestures', () => {
  it('performs Start on pointer release while Idle without waiting for a double-click interval', () => {
    const pressed = pressWidget(widgetState(idleTimer()), 1_000, POINT);
    const released = releaseWidget(pressed, 1_010, INTERVAL);

    expect(released.press).toBeNull();
    expect(released.timer).toEqual({
      status: 'running',
      startInstant: 1_000,
      debounceUntil: 1_410,
    });
    expect(elapsedMs(released.timer, 1_010)).toBe(10);
  });

  it('performs Reset on pointer release while Running', () => {
    const running = startedAt(1_000);
    const released = releaseWidget(pressWidget(running, 5_000, POINT), 5_010, INTERVAL);

    expect(released.timer.status).toBe('idle');
    expect(released.timer.startInstant).toBeNull();
    expect(elapsedMs(released.timer, 10_000)).toBe(0);
    expect(formatElapsed(elapsedMs(released.timer, 10_000))).toBe('0:00:00');
  });

  it('records the press instant as the Start instant, not the release instant', () => {
    const pressed = pressWidget(widgetState(idleTimer()), 2_000, POINT);
    const released = releaseWidget(pressed, 2_399, INTERVAL);

    expect(released.timer.status).toBe('running');
    expect(released.timer.startInstant).toBe(2_000);
    expect(elapsedMs(released.timer, 3_399)).toBe(1_399);
  });

  it('ignores a second Idle click within the Debounce after Start', () => {
    const started = startedAt(1_000);
    const second = click(started, 1_100);

    expect(second.timer).toBe(started.timer);
    expect(second.timer.status).toBe('running');
    expect(second.timer.startInstant).toBe(1_000);
    expect(elapsedMs(second.timer, 1_110)).toBe(110);
  });

  it('ignores a second Running click within the Debounce after Reset', () => {
    const running = startedAt(1_000);
    const reset = click(running, 5_000);
    const second = click(reset, 5_100);

    expect(reset.timer.status).toBe('idle');
    expect(second.timer).toBe(reset.timer);
    expect(second.timer.status).toBe('idle');
    expect(elapsedMs(second.timer, 10_000)).toBe(0);
  });

  it('does not extend the Debounce when clicks are ignored', () => {
    const started = startedAt(1_000);
    const ignored = click(started, 1_200);
    const acceptedAtBoundary = click(ignored, 1_400);

    expect(acceptedAtBoundary.timer.status).toBe('idle');
    expect(acceptedAtBoundary.timer.startInstant).toBeNull();
  });

  it('accepts a click at the Debounce boundary after Start', () => {
    const started = startedAt(1_000);
    const reset = click(started, 1_400);

    expect(reset.timer.status).toBe('idle');
  });

  it('accepts a click at the Debounce boundary after Reset', () => {
    const running = startedAt(1_000);
    const reset = click(running, 5_000);
    const restart = click(reset, 5_400);

    expect(restart.timer.status).toBe('running');
    expect(restart.timer.startInstant).toBe(5_400);
  });

  it('accepts at most the first click and the next click outside the Debounce in a rapid sequence', () => {
    const idle = widgetState(idleTimer());
    const first = click(idle, 1_000);
    const second = click(first, 1_050);
    const third = click(second, 1_100);
    const fourth = click(third, 1_150);
    const fifth = click(fourth, 1_200);

    expect(first.timer.status).toBe('running');
    expect(fifth.timer.status).toBe('running');
    expect(fifth.timer.startInstant).toBe(1_000);
    expect(elapsedMs(fifth.timer, 1_210)).toBe(210);

    const acceptedReset = click(fifth, 1_400);
    expect(acceptedReset.timer.status).toBe('idle');

    const ignoredRestart = click(acceptedReset, 1_500);
    const ignoredAgain = click(ignoredRestart, 1_700);
    expect(ignoredAgain.timer.status).toBe('idle');
  });
});

describe('press-and-hold and drag gestures', () => {
  it('does nothing when the Widget is pressed and held without moving while Idle', () => {
    const pressed = pressWidget(widgetState(idleTimer()), 1_000, POINT);
    const released = releaseWidget(pressed, 1_400, INTERVAL);

    expect(released).toEqual(widgetState(idleTimer()));
    expect(released.timer).toBe(pressed.timer);
  });

  it('does nothing when the Widget is pressed and held without moving while Running', () => {
    const running = startedAt(1_000);
    const pressed = pressWidget(running, 2_000, POINT);
    const released = releaseWidget(pressed, 2_400, INTERVAL);

    expect(released.timer).toBe(running.timer);
    expect(released.timer.status).toBe('running');
    expect(elapsedMs(released.timer, 2_000)).toBe(1_000);
    expect(elapsedMs(released.timer, 3_000)).toBe(2_000);
  });

  it.each([
    ['Idle', () => widgetState(idleTimer())],
    ['Running', () => startedAt(1_000)],
  ])('moves the Widget by the pointer delta while %s', (_label, makeState) => {
    const state = makeState();
    const pressed = pressWidget(state, 1_000, POINT);
    const dragged = dragWidget(pressed, { x: 130, y: 180 });

    expect(dragged.move).toEqual({ dx: 30, dy: -20 });
    expect(dragged.state.press?.isDragging).toBe(true);
    expect(dragged.state.timer).toBe(state.timer);
  });

  it('starts dragging on movement before the hold threshold instead of deferring it', () => {
    const pressed = pressWidget(widgetState(idleTimer()), 1_000, POINT);
    const earlyMove = dragWidget(pressed, { x: 105, y: 205 });

    expect(earlyMove.move).toEqual({ dx: 5, dy: 5 });
    expect(earlyMove.state.press?.isDragging).toBe(true);

    const drag = dragWidget(earlyMove.state, { x: 140, y: 180 });
    expect(drag.move).toEqual({ dx: 35, dy: -25 });
  });

  it('does not treat a zero-delta pointer move as a drag', () => {
    const pressed = pressWidget(widgetState(idleTimer()), 1_000, POINT);
    const samePoint = dragWidget(pressed, POINT);

    expect(samePoint.move).toBeNull();
    expect(samePoint.state.press?.isDragging).toBe(false);

    const released = releaseWidget(samePoint.state, 1_100, INTERVAL);
    expect(released.timer.status).toBe('running');
  });

  it('emits one delta per pointer movement while dragging', () => {
    const pressed = pressWidget(widgetState(idleTimer()), 1_000, POINT);
    const first = dragWidget(pressed, { x: 110, y: 190 });
    const second = dragWidget(first.state, { x: 110, y: 160 });

    expect(first.move).toEqual({ dx: 10, dy: -10 });
    expect(second.move).toEqual({ dx: 0, dy: -30 });
  });

  it('never performs Start when a Drag is released while Idle, regardless of duration', () => {
    const pressed = pressWidget(widgetState(idleTimer()), 1_000, POINT);
    const dragged = dragWidget(pressed, { x: 130, y: 180 });
    const released = releaseWidget(dragged.state, 1_900, INTERVAL);

    expect(released.press).toBeNull();
    expect(released.timer).toBe(pressed.timer);
    expect(elapsedMs(released.timer, 10_000)).toBe(0);
  });

  it('never changes the Timer when a Drag is released while Running, and Elapsed stays live', () => {
    const running = startedAt(1_000);
    const pressed = pressWidget(running, 2_000, POINT);
    const dragged = dragWidget(pressed, { x: 130, y: 180 });
    const released = releaseWidget(dragged.state, 2_900, INTERVAL);

    expect(released.press).toBeNull();
    expect(released.timer).toBe(running.timer);
    expect(released.timer.status).toBe('running');
    expect(elapsedMs(released.timer, 2_900)).toBe(1_900);
    expect(elapsedMs(released.timer, 3_900)).toBe(2_900);
    expect(formatElapsed(elapsedMs(released.timer, 3_900))).toBe('0:00:02');
  });

  it('drops a press without a click when the gesture is cancelled', () => {
    const running = startedAt(1_000);
    const pressed = pressWidget(running, 2_000, POINT);
    const dragged = dragWidget(pressed, { x: 130, y: 180 });
    const cancelled = cancelPress(dragged.state);

    expect(cancelled.press).toBeNull();
    expect(cancelled.timer).toBe(running.timer);

    const idleCancelled = cancelPress(pressWidget(widgetState(idleTimer()), 2_000, POINT));
    expect(idleCancelled).toEqual(widgetState(idleTimer()));
  });
});

describe('formatElapsed', () => {
  it('formats zero as H:MM:SS', () => {
    expect(formatElapsed(0)).toBe('0:00:00');
  });

  it('floors sub-second values and pads minutes and seconds to two digits', () => {
    expect(formatElapsed(999)).toBe('0:00:00');
    expect(formatElapsed(1_000)).toBe('0:00:01');
    expect(formatElapsed(9_999)).toBe('0:00:09');
    expect(formatElapsed(60_000)).toBe('0:01:00');
  });

  it('rolls 59:59 over to 1:00:00 with unpadded hours', () => {
    expect(formatElapsed(59 * 60_000 + 59_000)).toBe('0:59:59');
    expect(formatElapsed(59 * 60_000 + 59_999)).toBe('0:59:59');
    expect(formatElapsed(60 * 60_000)).toBe('1:00:00');
  });

  it('keeps hours unpadded and minutes and seconds padded past nine hours', () => {
    expect(formatElapsed(9 * 3_600_000 + 5 * 60_000 + 3_000)).toBe('9:05:03');
    expect(formatElapsed(10 * 3_600_000)).toBe('10:00:00');
    expect(formatElapsed(100 * 3_600_000 + 1_000)).toBe('100:00:01');
  });

  it('treats negative elapsed values as zero', () => {
    expect(formatElapsed(-1_500)).toBe('0:00:00');
  });
});

describe.each([200, 250, 400, 600, 1_000])(
  'single-click gesture decisions with a %ims Debounce',
  (interval) => {
    it('performs Start immediately with the press instant as the Start instant', () => {
      const started = startedAt(1_000, interval);

      expect(started.timer.status).toBe('running');
      expect(started.timer.startInstant).toBe(1_000);
      expect(started.timer.debounceUntil).toBe(1_010 + interval);
      expect(elapsedMs(started.timer, 1_010)).toBe(10);
      expect(elapsedMs(started.timer, 1_010 + interval + 1_000)).toBe(interval + 1_010);
    });

    it('ignores an Idle click completed just inside the Debounce after Start', () => {
      const started = startedAt(1_000, interval);
      const ignored = click(started, 1_010 + interval - 11, interval);

      expect(ignored.timer).toBe(started.timer);
      expect(ignored.timer.status).toBe('running');
      expect(ignored.timer.startInstant).toBe(1_000);
    });

    it('accepts an Idle click completed at the Debounce boundary as Reset', () => {
      const started = startedAt(1_000, interval);
      const reset = click(started, 1_010 + interval - 10, interval);

      expect(reset.timer.status).toBe('idle');
      expect(reset.timer.startInstant).toBeNull();
      expect(elapsedMs(reset.timer, 20_000)).toBe(0);
    });

    it('performs Reset on one Running click and ignores a follow-up inside the Debounce', () => {
      const running = startedAt(1_000, interval);
      const reset = click(running, 5_000, interval);
      const ignoredRestart = click(reset, 5_100, interval);

      expect(reset.timer.status).toBe('idle');
      expect(ignoredRestart.timer).toBe(reset.timer);
      expect(ignoredRestart.timer.status).toBe('idle');
      expect(elapsedMs(ignoredRestart.timer, 20_000)).toBe(0);
    });

    it('does not extend the Debounce after an ignored click', () => {
      const running = startedAt(1_000, interval);
      const reset = click(running, 5_000, interval);
      const ignored = click(reset, 5_100, interval);
      const acceptedRestart = click(ignored, 5_010 + interval - 10, interval);

      expect(acceptedRestart.timer.status).toBe('running');
      expect(acceptedRestart.timer.startInstant).toBe(5_010 + interval - 10);
    });

    it('treats a release just inside the hold threshold as a click', () => {
      const pressed = pressWidget(widgetState(idleTimer()), 2_000, POINT);
      const released = releaseWidget(pressed, 2_000 + interval - 1, interval).timer;

      expect(released.status).toBe('running');
      expect(released.startInstant).toBe(2_000);
      expect(released.debounceUntil).toBe(2_000 + interval - 1 + interval);
    });

    it('treats a press-and-hold at the hold threshold as a no-op while Idle', () => {
      const pressed = pressWidget(widgetState(idleTimer()), 2_000, POINT);
      const held = releaseWidget(pressed, 2_000 + interval, interval);

      expect(held.timer).toBe(pressed.timer);
      expect(held.timer.status).toBe('idle');
      expect(held.timer.debounceUntil).toBeNull();
      expect(elapsedMs(held.timer, 20_000)).toBe(0);
    });

    it('leaves the Running Timer and Elapsed unchanged on a press-and-hold', () => {
      const running = startedAt(1_000, interval);
      const pressed = pressWidget(running, 5_000, POINT);
      const held = releaseWidget(pressed, 5_000 + interval * 3, interval);

      expect(held.timer).toBe(running.timer);
      expect(held.timer.status).toBe('running');
      expect(held.timer.startInstant).toBe(1_000);
      expect(elapsedMs(held.timer, 5_000 + interval * 3)).toBe(4_000 + interval * 3);
    });

    it('performs a fresh click after a press-and-hold while Idle', () => {
      const idle = widgetState(idleTimer());
      const held = releaseWidget(pressWidget(idle, 2_000, POINT), 2_000 + interval, interval);
      const released = releaseWidget(
        pressWidget(held, 4_000, POINT),
        4_000 + interval - 1,
        interval,
      );

      expect(released.timer.status).toBe('running');
      expect(released.timer.startInstant).toBe(4_000);
    });
  },
);

describe('Elapsed measurement', () => {
  it('keeps advancing Elapsed through a long gap without any intervening events', () => {
    const running = startedAt(1_000).timer;
    const twoHoursLater = 1_000 + 2 * 60 * 60 * 1_000;

    expect(elapsedMs(running, twoHoursLater)).toBe(7_200_000);
    expect(formatElapsed(elapsedMs(running, twoHoursLater))).toBe('2:00:00');
  });

  it('clamps Elapsed at zero if the clock reads before the Start instant', () => {
    const running = startedAt(5_000).timer;

    expect(elapsedMs(running, 4_000)).toBe(0);
  });

  it('reports Elapsed as zero while Idle even with a Debounce pending', () => {
    const running = startedAt(1_000).timer;
    const reset: Timer = click(widgetState(running), 5_000).timer;

    expect(reset.status).toBe('idle');
    expect(elapsedMs(reset, 10_000)).toBe(0);
  });
});
