export interface Size {
  readonly width: number;
  readonly height: number;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Rectangle extends Point, Size {}

export const IDLE_DIAMETER = 56;
export const CAPSULE_WIDTH = 152;
export const CAPSULE_HEIGHT = 56;
export const SHADOW_MARGIN = 40;

export function idleWindowSize(): Size {
  const side = IDLE_DIAMETER + SHADOW_MARGIN * 2;
  return { width: side, height: side };
}

export function capsuleWindowSize(): Size {
  return {
    width: CAPSULE_WIDTH + SHADOW_MARGIN * 2,
    height: CAPSULE_HEIGHT + SHADOW_MARGIN * 2,
  };
}

export function resizeAroundAnchor(bounds: Rectangle, size: Size): Rectangle {
  const anchorX = bounds.x + bounds.width / 2;
  const anchorY = bounds.y + bounds.height / 2;

  return {
    x: Math.round(anchorX - size.width / 2),
    y: Math.round(anchorY - size.height / 2),
    width: size.width,
    height: size.height,
  };
}

export function defaultWindowBounds(workArea: Rectangle, size: Size): Rectangle {
  const anchorX = workArea.x + workArea.width / 2;
  const anchorY = workArea.y + workArea.height * 0.4;

  return {
    x: Math.round(anchorX - size.width / 2),
    y: Math.round(anchorY - size.height / 2),
    width: size.width,
    height: size.height,
  };
}

export function isPointOnIdleWidget(windowBounds: Rectangle, point: Point): boolean {
  const anchorX = windowBounds.x + windowBounds.width / 2;
  const anchorY = windowBounds.y + windowBounds.height / 2;
  const deltaX = point.x - anchorX;
  const deltaY = point.y - anchorY;
  const radius = IDLE_DIAMETER / 2;

  return deltaX * deltaX + deltaY * deltaY <= radius * radius;
}

export function isPointOnCapsuleWidget(windowBounds: Rectangle, point: Point): boolean {
  const anchorX = windowBounds.x + windowBounds.width / 2;
  const anchorY = windowBounds.y + windowBounds.height / 2;
  const deltaX = point.x - anchorX;
  const deltaY = point.y - anchorY;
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
