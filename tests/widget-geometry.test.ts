import { describe, expect, it } from 'vitest';

import {
  IDLE_DIAMETER,
  SHADOW_MARGIN,
  defaultWindowBounds,
  idleWindowSize,
  isPointOnIdleWidget,
} from '../src/main/widget-geometry';

describe('idleWindowSize', () => {
  it('leaves the shadow margin transparent around the 56px Circle', () => {
    expect(IDLE_DIAMETER).toBe(56);
    expect(idleWindowSize()).toEqual({
      width: IDLE_DIAMETER + SHADOW_MARGIN * 2,
      height: IDLE_DIAMETER + SHADOW_MARGIN * 2,
    });
    expect(idleWindowSize()).toEqual({ width: 136, height: 136 });
  });
});

describe('defaultWindowBounds', () => {
  it('centres the Widget horizontally and places its centre at 40 percent of the work area height', () => {
    const workArea = { x: 0, y: 0, width: 1920, height: 1080 };
    const size = { width: 136, height: 136 };

    expect(defaultWindowBounds(workArea, size)).toEqual({
      x: 892,
      y: 364,
      width: 136,
      height: 136,
    });
  });

  it('respects a work area offset and rounds to whole pixels', () => {
    const workArea = { x: 100, y: 50, width: 1001, height: 800 };
    const size = { width: 136, height: 136 };

    expect(defaultWindowBounds(workArea, size)).toEqual({
      x: 533,
      y: 302,
      width: 136,
      height: 136,
    });
  });
});

describe('isPointOnIdleWidget', () => {
  const windowBounds = { x: 100, y: 100, width: 136, height: 136 };

  it('accepts the centre and points inside the 56px Circle', () => {
    expect(isPointOnIdleWidget(windowBounds, { x: 168, y: 168 })).toBe(true);
    expect(isPointOnIdleWidget(windowBounds, { x: 196, y: 168 })).toBe(true);
    expect(isPointOnIdleWidget(windowBounds, { x: 168, y: 140 })).toBe(true);
  });

  it('rejects the transparent margin and the corners of the Circle bounding box', () => {
    expect(isPointOnIdleWidget(windowBounds, { x: 168, y: 139 })).toBe(false);
    expect(isPointOnIdleWidget(windowBounds, { x: 101, y: 101 })).toBe(false);
    expect(isPointOnIdleWidget(windowBounds, { x: 100, y: 100 })).toBe(false);
  });
});
