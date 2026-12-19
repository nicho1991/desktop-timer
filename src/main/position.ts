import { anchorOfBounds, parsePoint } from '../shared/geometry';
import type { Point, Rectangle, Size } from '../shared/geometry';
import { IDLE_DIAMETER } from './widget-geometry';

const DEFAULT_POSITION_HEIGHT_FRACTION = 0.4;

export interface Display {
  readonly bounds: Rectangle;
  readonly workArea: Rectangle;
}

export interface Displays {
  readonly primary: Display;
  readonly connected: readonly Display[];
}

export function defaultPosition(workArea: Rectangle): Point {
  return {
    x: Math.round(workArea.x + workArea.width / 2),
    y: Math.round(workArea.y + workArea.height * DEFAULT_POSITION_HEIGHT_FRACTION),
  };
}

export function windowBoundsAroundAnchor(position: Point, size: Size): Rectangle {
  return {
    x: Math.round(position.x - size.width / 2),
    y: Math.round(position.y - size.height / 2),
    width: size.width,
    height: size.height,
  };
}

export function windowPosition(bounds: Rectangle): Point {
  const anchor = anchorOfBounds(bounds);

  return {
    x: Math.round(anchor.x),
    y: Math.round(anchor.y),
  };
}

export function isPositionOnDisplay(position: Point, display: Display): boolean {
  const { x, y, width, height } = display.bounds;

  return position.x >= x && position.x < x + width && position.y >= y && position.y < y + height;
}

export function resolveLaunchPosition(remembered: Point | null, displays: Displays): Point {
  if (remembered === null) {
    return defaultPosition(displays.primary.workArea);
  }
  if (displays.connected.some((display) => isPositionOnDisplay(remembered, display))) {
    return remembered;
  }

  let nearest = clampPositionToDisplay(remembered, displays.primary);
  let nearestDistance = distanceSquared(remembered, nearest);

  for (const display of displays.connected) {
    const candidate = clampPositionToDisplay(remembered, display);
    const candidateDistance = distanceSquared(remembered, candidate);
    if (candidateDistance < nearestDistance) {
      nearest = candidate;
      nearestDistance = candidateDistance;
    }
  }

  return nearest;
}

function clampPositionToDisplay(position: Point, display: Display): Point {
  const { x, y, width, height } = display.workArea;
  const radius = IDLE_DIAMETER / 2;

  return {
    x: clamp(position.x, x + radius, x + width - radius),
    y: clamp(position.y, y + radius, y + height - radius),
  };
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum);
}

function distanceSquared(from: Point, to: Point): number {
  const deltaX = to.x - from.x;
  const deltaY = to.y - from.y;

  return deltaX * deltaX + deltaY * deltaY;
}

export function parseRememberedPosition(raw: string | null): Point | null {
  if (raw === null) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  return parsePoint(parsed);
}

export function formatRememberedPosition(position: Point): string {
  return `${JSON.stringify({ x: position.x, y: position.y }, null, 2)}\n`;
}
