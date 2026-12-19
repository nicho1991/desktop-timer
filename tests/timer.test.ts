import { describe, expect, it } from 'vitest';

import {
  advanceTimer,
  cancelPress,
  clickTimer,
  dragWidget,
  elapsedMs,
  formatElapsed,
  idleTimer,
  pressTimer,
  pressWidget,
  releaseTimer,
  releaseWidget,
  widgetState,
} from '../src/shared/timer';

const INTERVAL = 400;

describe('idleTimer', () => {
  it('starts Idle with no Start instant and no pending click', () => {
    expect(idleTimer()).toEqual({
      status: 'idle',
      startInstant: null,
      pendingClickInstant: null,
      pressedInstant: null,
    });
  });

  it('reports Elapsed as zero while Idle regardless of the clock', () => {
    const timer = idleTimer();

    expect(elapsedMs(timer, 1_000_000)).toBe(0);
    expect(formatElapsed(elapsedMs(timer, 1_000_000))).toBe('0:00:00');
  });
});

describe('clickTimer while Idle', () => {
  it('waits for the double-click interval before performing Start', () => {
    const clicked = clickTimer(idleTimer(), 1_000, INTERVAL);

    expect(clicked.status).toBe('idle');
    expect(clicked.pendingClickInstant).toBe(1_000);
    expect(elapsedMs(clicked, 1_399)).toBe(0);

    const started = advanceTimer(clicked, 1_399, INTERVAL);
    expect(started.status).toBe('idle');

    const settled = advanceTimer(started, 1_400, INTERVAL);
    expect(settled).toEqual({
      status: 'running',
      startInstant: 1_000,
      pendingClickInstant: null,
      pressedInstant: null,
    });
  });

  it('records the click instant as the Start instant, not the moment the interval elapsed', () => {
    const clicked = clickTimer(idleTimer(), 5_000, INTERVAL);
    const started = advanceTimer(clicked, 5_400, INTERVAL);

    expect(elapsedMs(started, 6_400)).toBe(1_400);
  });

  it('honours a different configured double-click interval', () => {
    const clicked = clickTimer(idleTimer(), 2_000, 250);

    expect(advanceTimer(clicked, 2_249, 250).status).toBe('idle');
    expect(advanceTimer(clicked, 2_250, 250).status).toBe('running');
  });

  it('ignores a double-click while Idle and leaves Elapsed at zero', () => {
    const firstClick = clickTimer(idleTimer(), 1_000, INTERVAL);
    const secondClick = clickTimer(firstClick, 1_200, INTERVAL);

    expect(secondClick).toEqual(idleTimer());
    expect(advanceTimer(secondClick, 10_000, INTERVAL)).toEqual(idleTimer());
    expect(elapsedMs(secondClick, 10_000)).toBe(0);
  });

  it('treats a click at or after the interval boundary as arriving after Start', () => {
    const firstClick = clickTimer(idleTimer(), 1_000, INTERVAL);
    const lateClick = clickTimer(firstClick, 1_400, INTERVAL);

    expect(lateClick).toEqual({
      status: 'running',
      startInstant: 1_000,
      pendingClickInstant: 1_400,
      pressedInstant: null,
    });
  });

  it('performs a fresh pending click after a double-click was ignored', () => {
    const firstClick = clickTimer(idleTimer(), 1_000, INTERVAL);
    const ignoredDoubleClick = clickTimer(firstClick, 1_200, INTERVAL);
    const nextClick = clickTimer(ignoredDoubleClick, 2_000, INTERVAL);

    expect(nextClick.pendingClickInstant).toBe(2_000);
    expect(advanceTimer(nextClick, 2_400, INTERVAL).status).toBe('running');
  });
});

describe('clickTimer while Running', () => {
  function runningTimer(startInstant = 1_000) {
    const clicked = clickTimer(idleTimer(), startInstant, INTERVAL);
    return advanceTimer(clicked, startInstant + INTERVAL, INTERVAL);
  }

  it('does nothing on a single click while Running', () => {
    const running = runningTimer();
    const clicked = clickTimer(running, 5_000, INTERVAL);

    expect(clicked.status).toBe('running');
    expect(clicked.startInstant).toBe(1_000);
    expect(elapsedMs(clicked, 5_000)).toBe(4_000);
    expect(elapsedMs(clicked, 6_000)).toBe(5_000);
    expect(advanceTimer(clicked, 5_400, INTERVAL)).toEqual(running);
  });

  it('performs Reset on a double-click while Running', () => {
    const running = runningTimer(1_000);
    const firstClick = clickTimer(running, 5_000, INTERVAL);

    expect(firstClick.status).toBe('running');
    expect(elapsedMs(firstClick, 6_000)).toBe(5_000);

    const reset = clickTimer(firstClick, 5_200, INTERVAL);

    expect(reset.status).toBe('idle');
    expect(reset.startInstant).toBeNull();
    expect(elapsedMs(reset, 10_000)).toBe(0);
    expect(formatElapsed(elapsedMs(reset, 10_000))).toBe('0:00:00');
  });

  it('keeps advancing Elapsed through a long gap without any intervening events', () => {
    const running = runningTimer(1_000);
    const twoHoursLater = 1_000 + 2 * 60 * 60 * 1_000;

    expect(elapsedMs(running, twoHoursLater)).toBe(7_200_000);
    expect(formatElapsed(elapsedMs(running, twoHoursLater))).toBe('2:00:00');
  });

  it('clamps Elapsed at zero if the clock reads before the Start instant', () => {
    const running = runningTimer(5_000);

    expect(elapsedMs(running, 4_000)).toBe(0);
  });
});

describe('advanceTimer while Running', () => {
  it('leaves the Running Timer unchanged', () => {
    const clicked = clickTimer(idleTimer(), 1_000, INTERVAL);
    const running = advanceTimer(clicked, 1_400, INTERVAL);

    expect(advanceTimer(running, 9_000, INTERVAL)).toEqual(running);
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
  'gesture decisions with a %ims double-click interval',
  (interval) => {
    function runningTimerAt(startInstant: number) {
      const clicked = clickTimer(idleTimer(), startInstant, interval);
      return advanceTimer(clicked, startInstant + interval, interval);
    }

    it('ignores an Idle double-click just inside the window, even after the window elapses', () => {
      const firstClick = clickTimer(idleTimer(), 1_000, interval);
      const secondClick = clickTimer(firstClick, 1_000 + interval - 1, interval);

      expect(secondClick).toEqual(idleTimer());
      expect(advanceTimer(secondClick, 1_000 + interval * 3, interval)).toEqual(idleTimer());
      expect(elapsedMs(secondClick, 1_000 + interval * 3)).toBe(0);
    });

    it('performs Start when a second Idle click lands at the window boundary', () => {
      const firstClick = clickTimer(idleTimer(), 1_000, interval);
      const secondClick = clickTimer(firstClick, 1_000 + interval, interval);

      expect(secondClick.status).toBe('running');
      expect(secondClick.startInstant).toBe(1_000);
    });

    it('performs Reset on a Running double-click just inside the window', () => {
      const running = runningTimerAt(1_000);
      const firstClick = clickTimer(running, 5_000, interval);
      const reset = clickTimer(firstClick, 5_000 + interval - 1, interval);

      expect(reset).toEqual(idleTimer());
      expect(elapsedMs(reset, 9_000)).toBe(0);
    });

    it('does not Reset when a Running second click lands at the window boundary', () => {
      const running = runningTimerAt(1_000);
      const firstClick = clickTimer(running, 5_000, interval);
      const secondClick = clickTimer(firstClick, 5_000 + interval, interval);

      expect(secondClick.status).toBe('running');
      expect(secondClick.startInstant).toBe(1_000);
      expect(secondClick.pendingClickInstant).toBe(5_000 + interval);
      expect(elapsedMs(secondClick, 5_000 + interval)).toBe(4_000 + interval);
      expect(
        advanceTimer(secondClick, 5_000 + interval * 2, interval).pendingClickInstant,
      ).toBeNull();
    });

    it('does not Reset when two Running clicks are separated by more than the window', () => {
      const running = runningTimerAt(1_000);
      const firstClick = clickTimer(running, 5_000, interval);
      const laterClick = clickTimer(firstClick, 5_000 + interval + 1, interval);

      expect(laterClick.status).toBe('running');
      expect(laterClick.startInstant).toBe(1_000);
      expect(laterClick.pendingClickInstant).toBe(5_000 + interval + 1);
    });

    it('treats a release just inside the hold threshold as a click', () => {
      const pressed = pressTimer(idleTimer(), 2_000, interval);
      const releaseInstant = 2_000 + interval - 1;
      const released = releaseTimer(pressed, releaseInstant, interval);

      expect(released.status).toBe('idle');
      expect(released.pendingClickInstant).toBe(releaseInstant);
      expect(advanceTimer(released, releaseInstant + interval - 1, interval).status).toBe('idle');

      const started = advanceTimer(released, releaseInstant + interval, interval);
      expect(started.status).toBe('running');
      expect(started.startInstant).toBe(releaseInstant);
    });

    it('treats a press-and-hold at the hold threshold as a no-op while Idle', () => {
      const pressed = pressTimer(idleTimer(), 2_000, interval);
      const held = releaseTimer(pressed, 2_000 + interval, interval);

      expect(held.status).toBe('idle');
      expect(held.pendingClickInstant).toBeNull();
      expect(elapsedMs(held, 20_000)).toBe(0);
      expect(advanceTimer(held, 20_000, interval).status).toBe('idle');
    });

    it('leaves the Running Timer and Elapsed unchanged on a press-and-hold', () => {
      const running = runningTimerAt(1_000);
      const pressed = pressTimer(running, 5_000, interval);
      const held = releaseTimer(pressed, 5_000 + interval * 3, interval);

      expect(held.status).toBe('running');
      expect(held.startInstant).toBe(1_000);
      expect(held.pendingClickInstant).toBeNull();
      expect(elapsedMs(held, 5_000 + interval * 3)).toBe(4_000 + interval * 3);
      expect(advanceTimer(held, 6_000 + interval * 3, interval)).toEqual(held);
    });

    it('performs Reset on a Running double-click made of two short presses', () => {
      const running = runningTimerAt(1_000);
      const firstPress = pressTimer(running, 5_000, interval);
      const firstRelease = releaseTimer(firstPress, 5_010, interval);
      const secondPress = pressTimer(firstRelease, 5_090, interval);
      const reset = releaseTimer(secondPress, 5_100, interval);

      expect(reset).toEqual(idleTimer());
    });

    it('ignores an Idle double-click made of two short presses', () => {
      const firstPress = pressTimer(idleTimer(), 5_000, interval);
      const firstRelease = releaseTimer(firstPress, 5_010, interval);
      const secondPress = pressTimer(firstRelease, 5_090, interval);
      const secondRelease = releaseTimer(secondPress, 5_100, interval);

      expect(secondRelease).toEqual(idleTimer());
      expect(advanceTimer(secondRelease, 30_000, interval).status).toBe('idle');
    });

    it('performs a fresh click after a press-and-hold while Idle', () => {
      const held = releaseTimer(
        pressTimer(idleTimer(), 2_000, interval),
        2_000 + interval,
        interval,
      );
      const pressed = pressTimer(held, 4_000, interval);
      const released = releaseTimer(pressed, 4_000 + interval - 1, interval);
      const started = advanceTimer(released, 4_000 + 2 * interval - 1, interval);

      expect(started.status).toBe('running');
      expect(started.startInstant).toBe(4_000 + interval - 1);
    });
  },
);

describe('press-and-hold gestures', () => {
  function runningState(startInstant = 1_000) {
    const clicked = clickTimer(idleTimer(), startInstant, INTERVAL);
    return widgetState(advanceTimer(clicked, startInstant + INTERVAL, INTERVAL));
  }

  const POINT = { x: 100, y: 200 };

  it('treats a release before the hold threshold as a click that performs Start while Idle', () => {
    const pressed = pressWidget(widgetState(idleTimer()), 1_000, POINT);
    const released = releaseWidget(pressed, 1_100, INTERVAL);

    expect(released.isClick).toBe(true);
    expect(released.state.press).toBeNull();
    expect(elapsedMs(released.state.timer, 1_500)).toBe(0);
    expect(advanceTimer(released.state.timer, 1_500, INTERVAL).status).toBe('running');
    expect(elapsedMs(advanceTimer(released.state.timer, 1_500, INTERVAL), 2_500)).toBe(1_400);
  });

  it('does nothing when the Widget is pressed and held without moving while Idle', () => {
    const pressed = pressWidget(widgetState(idleTimer()), 1_000, POINT);
    const released = releaseWidget(pressed, 1_400, INTERVAL);

    expect(released.isClick).toBe(false);
    expect(released.state).toEqual(widgetState(idleTimer()));
    expect(advanceTimer(released.state.timer, 10_000, INTERVAL)).toEqual(idleTimer());
  });

  it('does nothing when the Widget is pressed and held without moving while Running', () => {
    const running = runningState();
    const pressed = pressWidget(running, 2_000, POINT);
    const released = releaseWidget(pressed, 2_400, INTERVAL);

    expect(released.isClick).toBe(false);
    expect(released.state.timer).toEqual(running.timer);
    expect(released.state.timer.status).toBe('running');
    expect(elapsedMs(released.state.timer, 2_000)).toBe(1_000);
    expect(elapsedMs(released.state.timer, 3_000)).toBe(2_000);
  });

  it.each([
    ['Idle', () => widgetState(idleTimer())],
    ['Running', () => runningState()],
  ])(
    'moves the Widget by the pointer delta once the press is held, while %s',
    (_label, makeState) => {
      const state = makeState();
      const pressed = pressWidget(state, 1_000, POINT);
      const dragged = dragWidget(pressed, 1_400, { x: 130, y: 180 }, INTERVAL);

      expect(dragged.move).toEqual({ dx: 30, dy: -20 });
      expect(dragged.state.press?.isDragging).toBe(true);
      expect(dragged.state.timer).toEqual(state.timer);
    },
  );

  it('ignores pointer movement before the hold threshold and does not jump when the drag starts', () => {
    const pressed = pressWidget(widgetState(idleTimer()), 1_000, POINT);
    const earlyMove = dragWidget(pressed, 1_200, { x: 105, y: 205 }, INTERVAL);

    expect(earlyMove.move).toBeNull();
    expect(earlyMove.state.press?.isDragging).toBe(false);

    const drag = dragWidget(earlyMove.state, 1_450, { x: 140, y: 180 }, INTERVAL);
    expect(drag.move).toEqual({ dx: 35, dy: -25 });
    expect(drag.state.press?.isDragging).toBe(true);
  });

  it('emits one delta per pointer movement while dragging', () => {
    const pressed = pressWidget(widgetState(idleTimer()), 1_000, POINT);
    const first = dragWidget(pressed, 1_500, { x: 110, y: 190 }, INTERVAL);
    const second = dragWidget(first.state, 1_600, { x: 110, y: 160 }, INTERVAL);

    expect(first.move).toEqual({ dx: 10, dy: -10 });
    expect(second.move).toEqual({ dx: 0, dy: -30 });
  });

  it('uses the configured double-click interval as the hold threshold', () => {
    const pressed = pressWidget(widgetState(idleTimer()), 1_000, POINT);
    const pressedAtZero = pressWidget(widgetState(idleTimer()), 0, POINT);

    expect(dragWidget(pressed, 1_200, { x: 130, y: 180 }, 600).move).toBeNull();
    expect(dragWidget(pressed, 1_200, { x: 130, y: 180 }, 200).move).toEqual({ dx: 30, dy: -20 });
    expect(dragWidget(pressedAtZero, 799, { x: 130, y: 180 }, 800).move).toBeNull();
    expect(dragWidget(pressedAtZero, 800, { x: 130, y: 180 }, 800).move).toEqual({
      dx: 30,
      dy: -20,
    });
  });

  it('never performs Start when a drag is released while Idle', () => {
    const pressed = pressWidget(widgetState(idleTimer()), 1_000, POINT);
    const dragged = dragWidget(pressed, 1_500, { x: 130, y: 180 }, INTERVAL);
    const released = releaseWidget(dragged.state, 1_900, INTERVAL);

    expect(released.isClick).toBe(false);
    expect(released.state.press).toBeNull();
    expect(advanceTimer(released.state.timer, 10_000, INTERVAL)).toEqual(idleTimer());
    expect(elapsedMs(released.state.timer, 10_000)).toBe(0);
  });

  it('never changes the Timer when a drag is released while Running, and Elapsed stays live', () => {
    const running = runningState();
    const pressed = pressWidget(running, 2_000, POINT);
    const dragged = dragWidget(pressed, 2_500, { x: 130, y: 180 }, INTERVAL);
    const released = releaseWidget(dragged.state, 2_900, INTERVAL);

    expect(released.isClick).toBe(false);
    expect(released.state.timer).toEqual(running.timer);
    expect(released.state.timer.status).toBe('running');
    expect(elapsedMs(released.state.timer, 2_900)).toBe(1_900);
    expect(elapsedMs(released.state.timer, 3_900)).toBe(2_900);
    expect(formatElapsed(elapsedMs(released.state.timer, 3_900))).toBe('0:00:02');
  });

  it('drops a press without a click when the gesture is cancelled', () => {
    const running = runningState();
    const pressed = pressWidget(running, 2_000, POINT);
    const dragged = dragWidget(pressed, 2_500, { x: 130, y: 180 }, INTERVAL);
    const cancelled = cancelPress(dragged.state);

    expect(cancelled.press).toBeNull();
    expect(cancelled.timer).toEqual(running.timer);
  });
});
