import { anchorOfBounds } from '../shared/geometry';
import type { Point, Rectangle, Size } from '../shared/geometry';

export type { Point, Rectangle, Size } from '../shared/geometry';

export const IDLE_DIAMETER = 56;
export const CAPSULE_WIDTH = 152;
export const CAPSULE_HEIGHT = 56;
export const SHADOW_MARGIN = 40;

export function idleWidgetSize(): Size {
  const side = IDLE_DIAMETER + SHADOW_MARGIN * 2;
  return { width: side, height: side };
}

export function capsuleWidgetSize(): Size {
  return {
    width: CAPSULE_WIDTH + SHADOW_MARGIN * 2,
    height: CAPSULE_HEIGHT + SHADOW_MARGIN * 2,
  };
}

export function resizeAroundAnchor(bounds: Rectangle, size: Size): Rectangle {
  const anchor = anchorOfBounds(bounds);

  return {
    x: Math.round(anchor.x - size.width / 2),
    y: Math.round(anchor.y - size.height / 2),
    width: size.width,
    height: size.height,
  };
}

export function isPointOnIdleWidget(windowBounds: Rectangle, point: Point): boolean {
  const anchor = anchorOfBounds(windowBounds);
  const deltaX = point.x - anchor.x;
  const deltaY = point.y - anchor.y;
  const radius = IDLE_DIAMETER / 2;

  return deltaX * deltaX + deltaY * deltaY <= radius * radius;
}

export function isPointOnCapsuleWidget(windowBounds: Rectangle, point: Point): boolean {
  const anchor = anchorOfBounds(windowBounds);
  const deltaX = point.x - anchor.x;
  const deltaY = point.y - anchor.y;
  const halfWidth = CAPSULE_WIDTH / 2;
  const halfHeight = CAPSULE_HEIGHT / 2;

  if (Math.abs(deltaY) > halfHeight) {
    return false;
  }

  const straightHalfWidth = halfWidth - halfHeight;
  if (Math.abs(deltaX) <= straightHalfWidth) {
    return true;
  }

  const capDeltaX = Math.abs(deltaX) - straightHalfWidth;
  return capDeltaX * capDeltaX + deltaY * deltaY <= halfHeight * halfHeight;
}
