import { describe, expect, it } from 'vitest';

import { parsePointerInput } from '../src/shared/pointer-input';

const validInput = {
  kind: 'down',
  pointerId: 1,
  button: 0,
  screenX: 2880,
  screenY: 414,
};

describe('parsePointerInput', () => {
  it('accepts every pointer input kind the input window forwards', () => {
    for (const kind of ['down', 'move', 'up', 'cancel', 'enter', 'leave']) {
      expect(parsePointerInput({ ...validInput, kind })).toEqual({ ...validInput, kind });
    }
  });

  it('rejects a payload that is not an object', () => {
    expect(parsePointerInput(null)).toBeNull();
    expect(parsePointerInput(undefined)).toBeNull();
    expect(parsePointerInput('down')).toBeNull();
  });

  it('rejects an unknown kind', () => {
    expect(parsePointerInput({ ...validInput, kind: 'press' })).toBeNull();
    expect(parsePointerInput({ ...validInput, kind: 1 })).toBeNull();
    expect(parsePointerInput({ ...validInput, kind: undefined })).toBeNull();
  });

  it('rejects missing or non-finite pointer fields', () => {
    expect(parsePointerInput({ ...validInput, pointerId: undefined })).toBeNull();
    expect(parsePointerInput({ ...validInput, button: '0' })).toBeNull();
    expect(parsePointerInput({ ...validInput, screenX: Number.NaN })).toBeNull();
    expect(parsePointerInput({ ...validInput, screenY: Number.POSITIVE_INFINITY })).toBeNull();
  });
});
