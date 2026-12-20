import { describe, expect, it } from 'vitest';

import {
  CAPSULE_HEIGHT,
  CAPSULE_WIDTH,
  IDLE_DIAMETER,
  SHADOW_MARGIN,
  capsuleWidgetSize,
  idleWidgetSize,
  inputWindowBounds,
  resizeAroundAnchor,
  widgetShapeRects,
} from '../src/main/widget-geometry';
import type { Rectangle } from '../src/main/widget-geometry';

describe('idleWidgetSize', () => {
  it('leaves the shadow margin transparent around the 56px Circle', () => {
    expect(IDLE_DIAMETER).toBe(56);
    expect(idleWidgetSize()).toEqual({
      width: IDLE_DIAMETER + SHADOW_MARGIN * 2,
      height: IDLE_DIAMETER + SHADOW_MARGIN * 2,
    });
    expect(idleWidgetSize()).toEqual({ width: 136, height: 136 });
  });
});

describe('capsuleWidgetSize', () => {
  it('leaves the shadow margin transparent around the 152x56 Capsule', () => {
    expect(CAPSULE_WIDTH).toBe(152);
    expect(CAPSULE_HEIGHT).toBe(56);
    expect(capsuleWidgetSize()).toEqual({
      width: CAPSULE_WIDTH + SHADOW_MARGIN * 2,
      height: CAPSULE_HEIGHT + SHADOW_MARGIN * 2,
    });
    expect(capsuleWidgetSize()).toEqual({ width: 232, height: 136 });
  });
});

describe('resizeAroundAnchor', () => {
  it('expands the window around its fixed Anchor when the Widget becomes Running', () => {
    const idleBounds = { x: 892, y: 364, width: 136, height: 136 };

    expect(resizeAroundAnchor(idleBounds, capsuleWidgetSize())).toEqual({
      x: 844,
      y: 364,
      width: 232,
      height: 136,
    });
  });

  it('returns to the original window bounds when the Widget becomes Idle again', () => {
    const idleBounds = { x: 892, y: 364, width: 136, height: 136 };
    const runningBounds = resizeAroundAnchor(idleBounds, capsuleWidgetSize());

    expect(resizeAroundAnchor(runningBounds, idleWidgetSize())).toEqual(idleBounds);
  });

  it('keeps the Anchor fixed for a moved Widget and rounds to whole pixels', () => {
    const movedBounds = { x: 301, y: 201, width: 232, height: 136 };

    expect(resizeAroundAnchor(movedBounds, idleWidgetSize())).toEqual({
      x: 349,
      y: 201,
      width: 136,
      height: 136,
    });
  });
});

describe('inputWindowBounds', () => {
  it('covers exactly the visible Circle while Idle', () => {
    expect(inputWindowBounds({ x: 2812, y: 346, width: 136, height: 136 }, 'idle')).toEqual({
      x: 2852,
      y: 386,
      width: 56,
      height: 56,
    });
  });

  it('covers exactly the visible Capsule while Running', () => {
    expect(inputWindowBounds({ x: 2764, y: 346, width: 232, height: 136 }, 'running')).toEqual({
      x: 2804,
      y: 386,
      width: 152,
      height: 56,
    });
  });

  it('keeps the input window centred on the Anchor as the Widget changes state', () => {
    const idleWindow = { x: 301, y: 201, width: 136, height: 136 };
    const idleInput = inputWindowBounds(idleWindow, 'idle');
    const runningInput = inputWindowBounds(
      resizeAroundAnchor(idleWindow, capsuleWidgetSize()),
      'running',
    );
    const movedWindow = { x: 521, y: 331, width: 232, height: 136 };
    const movedInput = inputWindowBounds(movedWindow, 'running');

    expect(idleInput.x + idleInput.width / 2).toBe(369);
    expect(runningInput.x + runningInput.width / 2).toBe(369);
    expect(runningInput.y + runningInput.height / 2).toBe(idleInput.y + idleInput.height / 2);
    expect(movedInput.x + movedInput.width / 2).toBe(521 + 232 / 2);
  });
});

describe('widgetShapeRects', () => {
  function covers(rects: Rectangle[], x: number, y: number): boolean {
    return rects.some(
      (rect) => x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height,
    );
  }

  it('builds the rounded Circle row by row', () => {
    const rects = widgetShapeRects('idle');

    expect(rects).toHaveLength(56);
    expect(rects[0]).toEqual({ x: 23, y: 0, width: 10, height: 1 });
    expect(rects[27]).toEqual({ x: 0, y: 27, width: 56, height: 1 });
    expect(rects[28]).toEqual({ x: 0, y: 28, width: 56, height: 1 });
    expect(rects[55]).toEqual({ x: 23, y: 55, width: 10, height: 1 });
    expect(covers(rects, 0, 0)).toBe(false);
    expect(covers(rects, 55, 0)).toBe(false);
    expect(covers(rects, 0, 55)).toBe(false);
    expect(covers(rects, 28, 28)).toBe(true);
    for (const rect of rects) {
      const mirrored = rects[55 - rect.y];
      expect(rect.width).toBe(mirrored?.width);
      expect(rect.x).toBe(mirrored?.x);
    }
  });

  it('builds the rounded Capsule row by row', () => {
    const rects = widgetShapeRects('running');

    expect(rects).toHaveLength(56);
    expect(rects[0]).toEqual({ x: 23, y: 0, width: 106, height: 1 });
    expect(rects[27]).toEqual({ x: 0, y: 27, width: 152, height: 1 });
    expect(rects[28]).toEqual({ x: 0, y: 28, width: 152, height: 1 });
    expect(rects[55]).toEqual({ x: 23, y: 55, width: 106, height: 1 });
    expect(covers(rects, 0, 0)).toBe(false);
    expect(covers(rects, 151, 55)).toBe(false);
    expect(covers(rects, 76, 28)).toBe(true);
    for (const rect of rects) {
      expect(rect.x).toBeGreaterThanOrEqual(0);
      expect(rect.y).toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.width).toBeLessThanOrEqual(152);
      expect(rect.height).toBe(1);
    }
  });

  it('covers the 56px Circle and nothing in the transparent margin', () => {
    const rects = widgetShapeRects('idle');

    expect(covers(rects, 28, 28)).toBe(true);
    expect(covers(rects, 28, 0)).toBe(true);
    expect(covers(rects, 0, 27)).toBe(true);
    expect(covers(rects, 55, 28)).toBe(true);
    expect(covers(rects, 0, 0)).toBe(false);
    expect(covers(rects, 55, 0)).toBe(false);
    expect(covers(rects, 0, 55)).toBe(false);
    expect(covers(rects, 55, 55)).toBe(false);
    expect(covers(rects, 22, 0)).toBe(false);
    expect(covers(rects, 33, 0)).toBe(false);
    expect(covers(rects, 0, 1)).toBe(false);
    for (const rect of rects) {
      expect(rect.x + rect.width / 2).toBe(28);
      expect(rect.x).toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.width).toBeLessThanOrEqual(56);
    }
  });

  it('covers the 152x56 Capsule and nothing in the transparent margin', () => {
    const rects = widgetShapeRects('running');

    expect(covers(rects, 76, 28)).toBe(true);
    expect(covers(rects, 24, 28)).toBe(true);
    expect(covers(rects, 128, 28)).toBe(true);
    expect(covers(rects, 76, 0)).toBe(true);
    expect(covers(rects, 76, 55)).toBe(true);
    expect(covers(rects, 0, 0)).toBe(false);
    expect(covers(rects, 151, 0)).toBe(false);
    expect(covers(rects, 0, 55)).toBe(false);
    expect(covers(rects, 151, 55)).toBe(false);
    expect(covers(rects, 22, 0)).toBe(false);
    expect(covers(rects, 129, 0)).toBe(false);
    for (const rect of rects) {
      expect(rect.x + rect.width / 2).toBe(76);
      expect(rect.x).toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.width).toBeLessThanOrEqual(152);
    }
  });
});
