import { describe, expect, it } from 'vitest';

import {
  DEFAULT_DOUBLE_CLICK_INTERVAL_MS,
  parseDoubleClickInterval,
} from '../src/main/double-click-interval';

describe('parseDoubleClickInterval', () => {
  it('defaults to 400 ms when there is no configuration', () => {
    expect(DEFAULT_DOUBLE_CLICK_INTERVAL_MS).toBe(400);
    expect(parseDoubleClickInterval('')).toBe(400);
  });

  it('reads DoubleClickInterval from the KDE section', () => {
    const kdeGlobals = ['[KDE]', 'DoubleClickInterval=500', ''].join('\n');

    expect(parseDoubleClickInterval(kdeGlobals)).toBe(500);
  });

  it('tolerates whitespace around the key and value', () => {
    const kdeGlobals = ['[KDE]', 'DoubleClickInterval = 600 ', ''].join('\n');

    expect(parseDoubleClickInterval(kdeGlobals)).toBe(600);
  });

  it('ignores the key outside the KDE section', () => {
    const kdeGlobals = [
      '[General]',
      'DoubleClickInterval=999',
      '[KDE]',
      'DoubleClickInterval=450',
      '',
    ].join('\n');

    expect(parseDoubleClickInterval(kdeGlobals)).toBe(450);
  });

  it('uses the last value when the KDE section repeats the key', () => {
    const kdeGlobals = ['[KDE]', 'DoubleClickInterval=300', 'DoubleClickInterval=700', ''].join(
      '\n',
    );

    expect(parseDoubleClickInterval(kdeGlobals)).toBe(700);
  });

  it('falls back for missing, unparseable, or non-positive values', () => {
    const invalidValues = ['', 'abc', '1.5', '0', '-400', '400ms'];

    for (const value of invalidValues) {
      const kdeGlobals = ['[KDE]', `DoubleClickInterval=${value}`, ''].join('\n');

      expect(parseDoubleClickInterval(kdeGlobals), value).toBe(400);
    }
  });

  it('handles CRLF line endings and comments', () => {
    const kdeGlobals = [
      '# comment',
      '[KDE]',
      '; another comment',
      'DoubleClickInterval=550',
      '',
    ].join('\r\n');

    expect(parseDoubleClickInterval(kdeGlobals)).toBe(550);
  });

  it('ignores a commented-out DoubleClickInterval', () => {
    const kdeGlobals = ['[KDE]', '#DoubleClickInterval=550', ''].join('\n');

    expect(parseDoubleClickInterval(kdeGlobals)).toBe(400);
  });
});
