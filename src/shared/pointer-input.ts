import { readFiniteNumbers } from './geometry';

export type PointerInputKind = 'down' | 'move' | 'up' | 'cancel' | 'enter' | 'leave';

export interface PointerInput {
  readonly kind: PointerInputKind;
  readonly pointerId: number;
  readonly button: number;
  readonly screenX: number;
  readonly screenY: number;
}

function isPointerInputKind(value: string): value is PointerInputKind {
  return (
    value === 'down' ||
    value === 'move' ||
    value === 'up' ||
    value === 'cancel' ||
    value === 'enter' ||
    value === 'leave'
  );
}

export function parsePointerInput(value: unknown): PointerInput | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const record = value as Record<string, unknown>;
  const kind = record['kind'];
  if (typeof kind !== 'string' || !isPointerInputKind(kind)) {
    return null;
  }

  const numbers = readFiniteNumbers(record, ['pointerId', 'button', 'screenX', 'screenY']);
  if (numbers === null) {
    return null;
  }

  return {
    kind,
    pointerId: numbers.pointerId,
    button: numbers.button,
    screenX: numbers.screenX,
    screenY: numbers.screenY,
  };
}
