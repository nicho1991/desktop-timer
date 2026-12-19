import { IDLE_DIAMETER } from './widget-geometry';
import type { Point, Rectangle, Size } from './widget-geometry';

const DEFAULT_POSITION_HEIGHT_FRACTION = 0.4;

/** A connected display's bounds and its work area, as reported by Electron. */
export interface Display {
  readonly bounds: Rectangle;
  readonly workArea: Rectangle;
}

/** The connected displays, one of which is the primary display. */
export interface Displays {
  readonly primary: Display;
  readonly connected: readonly Display[];
}

/**
 * The Default position: the Anchor horizontally centred in the work area and
 * placed at 40 percent of its height.
 */
export function defaultPosition(workArea: Rectangle): Point {
  return {
    x: Math.round(workArea.x + workArea.width / 2),
    y: Math.round(workArea.y + workArea.height * DEFAULT_POSITION_HEIGHT_FRACTION),
  };
}

/** The window bounds that keep the Widget's Anchor fixed at a Position. */
export function windowBoundsAroundAnchor(position: Point, size: Size): Rectangle {
  return {
    x: Math.round(position.x - size.width / 2),
    y: Math.round(position.y - size.height / 2),
    width: size.width,
    height: size.height,
  };
}

/** The Position a window currently sits at, read from its Anchor. */
export function windowPosition(bounds: Rectangle): Point {
  return {
    x: Math.round(bounds.x + bounds.width / 2),
    y: Math.round(bounds.y + bounds.height / 2),
  };
}

/** Whether a Position still lies on a connected display. */
export function isPositionOnDisplay(position: Point, display: Display): boolean {
  const { x, y, width, height } = display.bounds;

  return position.x >= x && position.x < x + width && position.y >= y && position.y < y + height;
}

/**
 * Where the Widget launches: the remembered Position while it still lies on a
 * connected display, the Default position when there is none, and otherwise the
 * closest Position that keeps the whole Circle inside a connected display's
 * work area.
 */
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

/**
 * Reads a remembered Position, or nothing when the stored document is absent,
 * unreadable, or not a Position. Nothing else is ever read from it.
 */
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

  if (typeof parsed !== 'object' || parsed === null) {
    return null;
  }
  if (!('x' in parsed) || !('y' in parsed)) {
    return null;
  }

  const { x, y } = parsed;
  if (typeof x !== 'number' || typeof y !== 'number') {
    return null;
  }
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }

  return { x, y };
}

/** Writes only the Position, never the Timer's state or Elapsed. */
export function formatRememberedPosition(position: Point): string {
  return `${JSON.stringify({ x: position.x, y: position.y }, null, 2)}\n`;
}
