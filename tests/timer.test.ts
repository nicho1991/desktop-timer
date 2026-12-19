import { describe, expect, it } from 'vitest';

import { advanceTimer, clickTimer, elapsedMs, formatElapsed, idleTimer } from '../src/shared/timer';

const INTERVAL = 400;

describe('idleTimer', () => {
  it('starts Idle with no Start instant and no pending click', () => {
    expect(idleTimer()).toEqual({ status: 'idle', startInstant: null, pendingClickInstant: null });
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
      pendingClickInstant: null,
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

    expect(clicked).toEqual(running);
    expect(clicked.status).toBe('running');
    expect(clicked.startInstant).toBe(1_000);
    expect(elapsedMs(clicked, 5_000)).toBe(4_000);
    expect(elapsedMs(clicked, 6_000)).toBe(5_000);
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
