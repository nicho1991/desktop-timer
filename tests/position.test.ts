import { describe, expect, it } from 'vitest';

import {
  defaultPosition,
  formatRememberedPosition,
  isPositionOnDisplay,
  parseRememberedPosition,
  resolveLaunchPosition,
  windowBoundsAroundAnchor,
  windowPosition,
} from '../src/main/position';
import { capsuleWidgetSize, idleWidgetSize, resizeAroundAnchor } from '../src/main/widget-geometry';
import type { Displays, Display } from '../src/main/position';

describe('defaultPosition', () => {
  it('centres the Widget horizontally and places it at 40 percent of the primary work area height', () => {
    const workArea = { x: 0, y: 0, width: 1920, height: 1080 };

    expect(defaultPosition(workArea)).toEqual({ x: 960, y: 432 });
  });

  it('respects a work area offset and rounds to whole pixels', () => {
    const workArea = { x: 100, y: 50, width: 1001, height: 800 };

    expect(defaultPosition(workArea)).toEqual({ x: 601, y: 370 });
  });
});

describe('windowBoundsAroundAnchor', () => {
  it('places the window of the Idle Widget around the Anchor', () => {
    const size = { width: 136, height: 136 };

    expect(windowBoundsAroundAnchor({ x: 960, y: 432 }, size)).toEqual({
      x: 892,
      y: 364,
      width: 136,
      height: 136,
    });
  });

  it('places the window of the Widget around a work-area offset Default position', () => {
    const workArea = { x: 100, y: 50, width: 1001, height: 800 };
    const size = { width: 136, height: 136 };

    expect(windowBoundsAroundAnchor(defaultPosition(workArea), size)).toEqual({
      x: 533,
      y: 302,
      width: 136,
      height: 136,
    });
  });
});

const primaryDisplay: Display = {
  bounds: { x: 0, y: 0, width: 1920, height: 1080 },
  workArea: { x: 0, y: 30, width: 1920, height: 1050 },
};

const secondDisplay: Display = {
  bounds: { x: 1920, y: 0, width: 2560, height: 1440 },
  workArea: { x: 1920, y: 0, width: 2560, height: 1400 },
};

describe('isPositionOnDisplay', () => {
  it('accepts a Position inside the display', () => {
    expect(isPositionOnDisplay({ x: 960, y: 432 }, primaryDisplay)).toBe(true);
    expect(isPositionOnDisplay({ x: 0, y: 0 }, primaryDisplay)).toBe(true);
    expect(isPositionOnDisplay({ x: 1919, y: 1079 }, primaryDisplay)).toBe(true);
  });

  it('accepts a Position under a panel, because it is still on the display', () => {
    expect(isPositionOnDisplay({ x: 960, y: 10 }, primaryDisplay)).toBe(true);
  });

  it('rejects a Position outside the display', () => {
    expect(isPositionOnDisplay({ x: -1, y: 400 }, primaryDisplay)).toBe(false);
    expect(isPositionOnDisplay({ x: 1920, y: 400 }, primaryDisplay)).toBe(false);
    expect(isPositionOnDisplay({ x: 400, y: 1080 }, primaryDisplay)).toBe(false);
    expect(isPositionOnDisplay({ x: 400, y: -40 }, primaryDisplay)).toBe(false);
  });
});

const singleScreen: Displays = { primary: primaryDisplay, connected: [primaryDisplay] };
const twoScreens: Displays = {
  primary: primaryDisplay,
  connected: [primaryDisplay, secondDisplay],
};

describe('resolveLaunchPosition', () => {
  it('uses the Default position when there is no remembered Position', () => {
    expect(resolveLaunchPosition(null, singleScreen)).toEqual({ x: 960, y: 450 });
  });

  it('restores a remembered Position that still lies on a connected display', () => {
    expect(resolveLaunchPosition({ x: 400, y: 300 }, singleScreen)).toEqual({ x: 400, y: 300 });
  });

  it('restores a remembered Position onto a second connected display', () => {
    expect(resolveLaunchPosition({ x: 3000, y: 500 }, twoScreens)).toEqual({ x: 3000, y: 500 });
  });

  it('brings a remembered Position that is no longer on any display back onto the nearest one', () => {
    expect(resolveLaunchPosition({ x: 5000, y: 500 }, twoScreens)).toEqual({ x: 4452, y: 500 });
  });

  it('brings a remembered Position left of the displays onto the primary display', () => {
    expect(resolveLaunchPosition({ x: -200, y: 400 }, twoScreens)).toEqual({ x: 28, y: 400 });
  });

  it('brings a remembered Position above the displays onto the nearest display work area', () => {
    expect(resolveLaunchPosition({ x: 400, y: -50 }, twoScreens)).toEqual({ x: 400, y: 58 });
  });

  it('brings a remembered Position below the displays back onto the nearest display', () => {
    expect(resolveLaunchPosition({ x: 500, y: 3000 }, twoScreens)).toEqual({ x: 500, y: 1052 });
  });
});

describe('parseRememberedPosition', () => {
  it('reads a remembered Position', () => {
    expect(parseRememberedPosition('{"x":400,"y":300}')).toEqual({ x: 400, y: 300 });
  });

  it('returns nothing when there is no remembered Position', () => {
    expect(parseRememberedPosition(null)).toBeNull();
    expect(parseRememberedPosition('')).toBeNull();
    expect(parseRememberedPosition('not json')).toBeNull();
  });

  it('returns nothing when the remembered Position is not a Position', () => {
    expect(parseRememberedPosition('{"x":400}')).toBeNull();
    expect(parseRememberedPosition('{"x":"400","y":300}')).toBeNull();
    expect(parseRememberedPosition('{"x":400,"y":null}')).toBeNull();
    expect(parseRememberedPosition('[400,300]')).toBeNull();
    expect(parseRememberedPosition('42')).toBeNull();
    expect(parseRememberedPosition('null')).toBeNull();
  });

  it('returns nothing when the remembered Position is not a finite point', () => {
    expect(parseRememberedPosition('{"x":1e999,"y":300}')).toBeNull();
    expect(parseRememberedPosition('{"x":400.5,"y":300}')).toEqual({ x: 400.5, y: 300 });
  });
});

describe('formatRememberedPosition', () => {
  it('writes a remembered Position that reads back unchanged', () => {
    const position = { x: -120, y: 640 };

    expect(parseRememberedPosition(formatRememberedPosition(position))).toEqual(position);
  });

  it('writes only the Position, never the Timer state or Elapsed', () => {
    const persisted: unknown = JSON.parse(formatRememberedPosition({ x: 400, y: 300 }));

    expect(persisted).toEqual({ x: 400, y: 300 });
    if (typeof persisted !== 'object' || persisted === null) {
      throw new Error('The remembered Position should be a JSON object');
    }
    expect(Object.keys(persisted).sort()).toEqual(['x', 'y']);
  });
});

describe('windowPosition', () => {
  it('reads the Anchor of the window of the Idle Widget as the Position', () => {
    const bounds = windowBoundsAroundAnchor({ x: 400, y: 300 }, idleWidgetSize());

    expect(windowPosition(bounds)).toEqual({ x: 400, y: 300 });
  });

  it('reads the same Position from the window of a Running Capsule, because the Anchor stays fixed', () => {
    const idleBounds = windowBoundsAroundAnchor({ x: 400, y: 300 }, idleWidgetSize());
    const capsuleBounds = resizeAroundAnchor(idleBounds, capsuleWidgetSize());

    expect(windowPosition(capsuleBounds)).toEqual({ x: 400, y: 300 });
    expect(resizeAroundAnchor(capsuleBounds, idleWidgetSize())).toEqual(idleBounds);
  });

  it('reads a Position that survives a round trip through the remembered document', () => {
    const bounds = windowBoundsAroundAnchor({ x: 1291, y: 487 }, capsuleWidgetSize());

    expect(parseRememberedPosition(formatRememberedPosition(windowPosition(bounds)))).toEqual({
      x: 1291,
      y: 487,
    });
  });
});
