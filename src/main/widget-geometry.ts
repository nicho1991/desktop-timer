import { anchorOfBounds } from '../shared/geometry';
import type { Point, Rectangle, Size } from '../shared/geometry';
import type { TimerStatus } from '../shared/timer';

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

function visibleShapeSize(status: TimerStatus): Size {
  return status === 'running'
    ? { width: CAPSULE_WIDTH, height: CAPSULE_HEIGHT }
    : { width: IDLE_DIAMETER, height: IDLE_DIAMETER };
}

/** The bounds of the input window that covers exactly the visible Widget. */
export function inputWindowBounds(windowBounds: Rectangle, status: TimerStatus): Rectangle {
  return windowBoundsAroundAnchorOf(anchorOfBounds(windowBounds), visibleShapeSize(status));
}

function windowBoundsAroundAnchorOf(anchor: Point, size: Size): Rectangle {
  return {
    x: Math.round(anchor.x - size.width / 2),
    y: Math.round(anchor.y - size.height / 2),
    width: size.width,
    height: size.height,
  };
}

/** One rect per pixel row covering the rounded visible shape in window-local coordinates. */
export function widgetShapeRects(status: TimerStatus): Rectangle[] {
  const size = visibleShapeSize(status);
  const radius = Math.min(size.width, size.height) / 2;
  const rects: Rectangle[] = [];

  for (let y = 0; y < size.height; y += 1) {
    const cornerDistance = Math.abs(y + 0.5 - size.height / 2) - (size.height / 2 - radius);
    const inset =
      cornerDistance > 0
        ? radius - Math.sqrt(Math.max(0, radius * radius - cornerDistance * cornerDistance))
        : 0;
    const left = Math.round(inset);
    const right = size.width - Math.round(inset);
    rects.push({ x: left, y, width: right - left, height: 1 });
  }

  return rects;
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
