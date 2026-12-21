import { describe, expect, it } from 'vitest';

import {
  CAPSULE_HEIGHT,
  CAPSULE_WIDTH,
  IDLE_DIAMETER,
  MENU_GAP,
  MENU_HEIGHT,
  MENU_WIDTH,
  SHADOW_MARGIN,
  capsuleWidgetSize,
  inputShapeRects,
  inputWindowBounds,
  menuLayout,
  widgetShapeRects,
} from '../src/main/widget-geometry';
import type { Rectangle } from '../src/main/widget-geometry';
import { anchorOfBounds } from '../src/shared/geometry';

describe('capsuleWidgetSize', () => {
  it('keeps the fixed Visual window Capsule-sized with its transparent shadow margin', () => {
    expect(CAPSULE_WIDTH).toBe(152);
    expect(CAPSULE_HEIGHT).toBe(56);
    expect(SHADOW_MARGIN).toBe(40);
    expect(capsuleWidgetSize()).toEqual({
      width: CAPSULE_WIDTH + SHADOW_MARGIN * 2,
      height: CAPSULE_HEIGHT + SHADOW_MARGIN * 2,
    });
    expect(capsuleWidgetSize()).toEqual({ width: 232, height: 136 });
  });
});

describe('inputWindowBounds', () => {
  it('keeps fixed Input window bounds large enough for the Capsule and the open Quit menu', () => {
    const visualBounds = { x: 844, y: 364, width: 232, height: 136 };

    expect(inputWindowBounds(visualBounds)).toEqual({
      x: 884,
      y: 404,
      width: Math.max(CAPSULE_WIDTH, MENU_WIDTH),
      height: CAPSULE_HEIGHT + MENU_GAP + MENU_HEIGHT,
    });
    expect(inputWindowBounds(visualBounds)).toEqual({
      x: 884,
      y: 404,
      width: 152,
      height: 100,
    });
  });

  it('places the fixed Input window Capsule area around the same Anchor as the Visual window', () => {
    const visualBounds = { x: 301, y: 201, width: 232, height: 136 };
    const inputBounds = inputWindowBounds(visualBounds);
    const anchor = anchorOfBounds(visualBounds);

    expect(anchor).toEqual({ x: 417, y: 269 });
    expect(inputBounds.x + CAPSULE_WIDTH / 2).toBe(anchor.x);
    expect(inputBounds.y + CAPSULE_HEIGHT / 2).toBe(anchor.y);
  });

  it('moves the Input window by the same Drag offset as the Visual window', () => {
    const visualBounds = { x: 844, y: 364, width: 232, height: 136 };
    const before = inputWindowBounds(visualBounds);
    const movedVisual = { ...visualBounds, x: visualBounds.x + 30, y: visualBounds.y - 20 };
    const after = inputWindowBounds(movedVisual);

    expect(after.x - before.x).toBe(30);
    expect(after.y - before.y).toBe(-20);
    expect(after.width).toBe(before.width);
    expect(after.height).toBe(before.height);
  });
});

describe('menuLayout', () => {
  it('lays the Quit menu out below the Capsule inside the fixed Input window', () => {
    expect(menuLayout()).toEqual({
      x: 0,
      y: CAPSULE_HEIGHT + MENU_GAP,
      width: MENU_WIDTH,
      height: MENU_HEIGHT,
    });
    expect(menuLayout()).toEqual({ x: 0, y: 60, width: 112, height: 40 });
  });
});

describe('widgetShapeRects', () => {
  function covers(rects: Rectangle[], x: number, y: number): boolean {
    return rects.some(
      (rect) => x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height,
    );
  }

  it('builds the rounded Circle mask centred inside the fixed Capsule-width Input window', () => {
    const rects = widgetShapeRects('circle');
    const offset = (CAPSULE_WIDTH - IDLE_DIAMETER) / 2;

    expect(rects).toHaveLength(56);
    expect(rects[0]).toEqual({ x: 23 + offset, y: 0, width: 10, height: 1 });
    expect(rects[27]).toEqual({ x: offset, y: 27, width: 56, height: 1 });
    expect(rects[28]).toEqual({ x: offset, y: 28, width: 56, height: 1 });
    expect(rects[55]).toEqual({ x: 23 + offset, y: 55, width: 10, height: 1 });
    expect(covers(rects, 0, 0)).toBe(false);
    expect(covers(rects, 55, 0)).toBe(false);
    expect(covers(rects, 0, 55)).toBe(false);
    expect(covers(rects, 76, 28)).toBe(true);
    expect(covers(rects, 48, 0)).toBe(false);
    for (const rect of rects) {
      const mirrored = rects[55 - rect.y];
      expect(rect.width).toBe(mirrored?.width);
      expect(rect.x).toBe(mirrored?.x);
      expect(rect.x + rect.width / 2).toBe(76);
    }
  });

  it('builds the rounded Capsule mask filling the Capsule area of the Input window', () => {
    const rects = widgetShapeRects('capsule');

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

  it('covers the 56px Circle and nothing in the transparent margin or Capsule-only area', () => {
    const rects = widgetShapeRects('circle');

    expect(covers(rects, 76, 28)).toBe(true);
    expect(covers(rects, 76, 0)).toBe(true);
    expect(covers(rects, 48, 27)).toBe(true);
    expect(covers(rects, 103, 28)).toBe(true);
    expect(covers(rects, 48, 0)).toBe(false);
    expect(covers(rects, 103, 0)).toBe(false);
    expect(covers(rects, 48, 55)).toBe(false);
    expect(covers(rects, 103, 55)).toBe(false);
    expect(covers(rects, 0, 28)).toBe(false);
    expect(covers(rects, 151, 28)).toBe(false);
    for (const rect of rects) {
      expect(rect.x).toBeGreaterThanOrEqual(48);
      expect(rect.x + rect.width).toBeLessThanOrEqual(104);
    }
  });

  it('covers the 152x56 Capsule and nothing in the transparent margin', () => {
    const rects = widgetShapeRects('capsule');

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

describe('inputShapeRects', () => {
  function covers(rects: Rectangle[], x: number, y: number): boolean {
    return rects.some(
      (rect) => x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height,
    );
  }

  it('uses the Circle shape alone while Idle with no menu open', () => {
    expect(inputShapeRects('circle', false)).toEqual(widgetShapeRects('circle'));
  });

  it('uses the Capsule shape alone during a morph or while Running with no menu open', () => {
    expect(inputShapeRects('capsule', false)).toEqual(widgetShapeRects('capsule'));
  });

  it('adds the Quit menu rectangle to the Circle shape while the menu is open', () => {
    const rects = inputShapeRects('circle', true);

    expect(rects).toEqual([...widgetShapeRects('circle'), menuLayout()]);
    expect(covers(rects, 76, 28)).toBe(true);
    expect(covers(rects, 56, 80)).toBe(true);
    expect(covers(rects, 111, 99)).toBe(true);
    expect(covers(rects, 112, 80)).toBe(false);
    expect(covers(rects, 56, 59)).toBe(false);
  });

  it('adds the Quit menu rectangle to the Capsule shape while the menu is open', () => {
    const rects = inputShapeRects('capsule', true);

    expect(rects).toEqual([...widgetShapeRects('capsule'), menuLayout()]);
    expect(covers(rects, 20, 28)).toBe(true);
    expect(covers(rects, 20, 80)).toBe(true);
    expect(covers(rects, 20, 59)).toBe(false);
  });
});
