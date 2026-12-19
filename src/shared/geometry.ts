export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Size {
  readonly width: number;
  readonly height: number;
}

export interface Rectangle extends Point, Size {}

export interface WidgetMove {
  readonly dx: number;
  readonly dy: number;
}

/** The centre of a rectangle: the Anchor of a Widget whose window it bounds. */
export function anchorOfBounds(bounds: Rectangle): Point {
  return {
    x: bounds.x + bounds.width / 2,
    y: bounds.y + bounds.height / 2,
  };
}

/** Reads two named finite numbers from an untrusted object, or nothing. */
export function readFiniteNumbers<Key extends string>(
  value: unknown,
  keys: readonly Key[],
): Record<Key, number> | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const record = value as Record<string, unknown>;
  const numbers = {} as Record<Key, number>;
  for (const key of keys) {
    const field = record[key];
    if (typeof field !== 'number' || !Number.isFinite(field)) {
      return null;
    }
    numbers[key] = field;
  }

  return numbers;
}

/** Reads a Position from an untrusted value, or nothing when it is not one. */
export function parsePoint(value: unknown): Point | null {
  const coordinates = readFiniteNumbers(value, ['x', 'y']);
  if (coordinates === null) {
    return null;
  }

  return { x: coordinates.x, y: coordinates.y };
}

/** Reads a Widget move from an untrusted value, rounded to whole pixels. */
export function parseWidgetMove(value: unknown): WidgetMove | null {
  const delta = readFiniteNumbers(value, ['dx', 'dy']);
  if (delta === null) {
    return null;
  }

  return { dx: Math.round(delta.dx), dy: Math.round(delta.dy) };
}
