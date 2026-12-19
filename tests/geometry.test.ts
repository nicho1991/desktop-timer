import { describe, expect, it } from 'vitest';

import { anchorOfBounds, parsePoint, parseWidgetMove } from '../src/shared/geometry';

describe('anchorOfBounds', () => {
  it('returns the centre of a window bounds rectangle', () => {
    expect(anchorOfBounds({ x: 100, y: 200, width: 136, height: 136 })).toEqual({
      x: 168,
      y: 268,
    });
  });
});

describe('parsePoint', () => {
  it('reads finite x and y coordinates', () => {
    expect(parsePoint({ x: 400, y: 300 })).toEqual({ x: 400, y: 300 });
  });

  it('rejects missing or non-finite coordinates', () => {
    expect(parsePoint(null)).toBeNull();
    expect(parsePoint({ x: 400 })).toBeNull();
    expect(parsePoint({ x: '400', y: 300 })).toBeNull();
    expect(parsePoint({ x: Number.POSITIVE_INFINITY, y: 300 })).toBeNull();
  });
});

describe('parseWidgetMove', () => {
  it('reads and rounds a finite move', () => {
    expect(parseWidgetMove({ dx: 12.6, dy: -4.4 })).toEqual({ dx: 13, dy: -4 });
  });

  it('rejects malformed or non-finite moves', () => {
    expect(parseWidgetMove(null)).toBeNull();
    expect(parseWidgetMove({ dx: 10 })).toBeNull();
    expect(parseWidgetMove({ dx: 10, dy: '20' })).toBeNull();
    expect(parseWidgetMove({ dx: Number.NaN, dy: 0 })).toBeNull();
  });
});
