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
export const SHADOW_MARGIN = 40;

export function idleWindowSize(): Size {
  const side = IDLE_DIAMETER + SHADOW_MARGIN * 2;
  return { width: side, height: side };
}

export function defaultWindowBounds(workArea: Rectangle, size: Size): Rectangle {
  const centreX = workArea.x + workArea.width / 2;
  const centreY = workArea.y + workArea.height * 0.4;

  return {
    x: Math.round(centreX - size.width / 2),
    y: Math.round(centreY - size.height / 2),
    width: size.width,
    height: size.height,
  };
}

export function isPointOnIdleWidget(windowBounds: Rectangle, point: Point): boolean {
  const centreX = windowBounds.x + windowBounds.width / 2;
  const centreY = windowBounds.y + windowBounds.height / 2;
  const deltaX = point.x - centreX;
  const deltaY = point.y - centreY;
  const radius = IDLE_DIAMETER / 2;

  return deltaX * deltaX + deltaY * deltaY <= radius * radius;
}
