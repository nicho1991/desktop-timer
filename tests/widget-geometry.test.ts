import { describe, expect, it } from 'vitest';

import {
  CAPSULE_HEIGHT,
  CAPSULE_WIDTH,
  IDLE_DIAMETER,
  SHADOW_MARGIN,
  capsuleWidgetSize,
  idleWidgetSize,
  isPointOnCapsuleWidget,
  isPointOnIdleWidget,
  resizeAroundAnchor,
} from '../src/main/widget-geometry';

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

describe('isPointOnCapsuleWidget', () => {
  const windowBounds = { x: 100, y: 100, width: 232, height: 136 };

  it('accepts the centre and points inside the 152x56 Capsule', () => {
    expect(isPointOnCapsuleWidget(windowBounds, { x: 216, y: 168 })).toBe(true);
    expect(isPointOnCapsuleWidget(windowBounds, { x: 150, y: 168 })).toBe(true);
    expect(isPointOnCapsuleWidget(windowBounds, { x: 282, y: 168 })).toBe(true);
    expect(isPointOnCapsuleWidget(windowBounds, { x: 188, y: 141 })).toBe(true);
    expect(isPointOnCapsuleWidget(windowBounds, { x: 244, y: 195 })).toBe(true);
  });

  it('rejects the transparent margin and the rounded-off Capsule corners', () => {
    expect(isPointOnCapsuleWidget(windowBounds, { x: 100, y: 100 })).toBe(false);
    expect(isPointOnCapsuleWidget(windowBounds, { x: 139, y: 168 })).toBe(false);
    expect(isPointOnCapsuleWidget(windowBounds, { x: 216, y: 139 })).toBe(false);
    expect(isPointOnCapsuleWidget(windowBounds, { x: 140, y: 140 })).toBe(false);
    expect(isPointOnCapsuleWidget(windowBounds, { x: 292, y: 196 })).toBe(false);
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
