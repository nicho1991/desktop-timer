import { describe, expect, it } from 'vitest';

import { DEFAULT_ACCENT_COLOR, parseAccentColor } from '../src/main/accent-color';

describe('parseAccentColor', () => {
  it('uses the Breeze light Accent as the fallback when there is no configuration', () => {
    expect(parseAccentColor('')).toBe(DEFAULT_ACCENT_COLOR);
    expect(DEFAULT_ACCENT_COLOR).toBe('#3daee9');
  });

  it('reads a hex value from the General section', () => {
    const kdeGlobals = ['[General]', 'AccentColor=#ff8800', ''].join('\n');

    expect(parseAccentColor(kdeGlobals)).toBe('#ff8800');
  });

  it('accepts uppercase hex and normalises it to lowercase', () => {
    const kdeGlobals = ['[General]', 'AccentColor=#FF8800', ''].join('\n');

    expect(parseAccentColor(kdeGlobals)).toBe('#ff8800');
  });

  it('accepts a short hex value and expands it', () => {
    const kdeGlobals = ['[General]', 'AccentColor=#f80', ''].join('\n');

    expect(parseAccentColor(kdeGlobals)).toBe('#ff8800');
  });

  it('reads an R,G,B triplet from the General section', () => {
    const kdeGlobals = ['[General]', 'AccentColor=255,136,0', ''].join('\n');

    expect(parseAccentColor(kdeGlobals)).toBe('#ff8800');
  });

  it('tolerates whitespace around a triplet', () => {
    const kdeGlobals = ['[General]', 'AccentColor = 255, 136, 0 ', ''].join('\n');

    expect(parseAccentColor(kdeGlobals)).toBe('#ff8800');
  });

  it('reads the value from the General section and ignores other sections', () => {
    const kdeGlobals = [
      '[KDE]',
      'AccentColor=#ff0000',
      '[Colors:Window]',
      'AccentColor=#00ff00',
      '[General]',
      'AccentColor=#0000ff',
      '',
    ].join('\n');

    expect(parseAccentColor(kdeGlobals)).toBe('#0000ff');
  });

  it('ignores an AccentColor outside the General section', () => {
    const kdeGlobals = [
      '[KDE]',
      'AccentColor=#ff0000',
      '[General]',
      'ColorScheme=BreezeDark',
      '',
    ].join('\n');

    expect(parseAccentColor(kdeGlobals)).toBe(DEFAULT_ACCENT_COLOR);
  });

  it('uses the last value when the General section repeats the key', () => {
    const kdeGlobals = ['[General]', 'AccentColor=#ff0000', 'AccentColor=#00ff00', ''].join('\n');

    expect(parseAccentColor(kdeGlobals)).toBe('#00ff00');
  });

  it('falls back for an out-of-range triplet or a partial triplet', () => {
    const invalidValues = ['256,0,0', '-1,0,0', '1,2', '1,2,3,4', 'a,b,c', '1.5,0,0', ''];

    for (const value of invalidValues) {
      const kdeGlobals = ['[General]', `AccentColor=${value}`, ''].join('\n');

      expect(parseAccentColor(kdeGlobals), value).toBe(DEFAULT_ACCENT_COLOR);
    }
  });

  it('falls back for malformed hex values', () => {
    const invalidValues = ['#12345', '#1234567', '#gggggg', 'red', '#'];

    for (const value of invalidValues) {
      const kdeGlobals = ['[General]', `AccentColor=${value}`, ''].join('\n');

      expect(parseAccentColor(kdeGlobals), value).toBe(DEFAULT_ACCENT_COLOR);
    }
  });

  it('handles CRLF line endings and comments', () => {
    const kdeGlobals = [
      '# comment',
      '[General]',
      '; another comment',
      'AccentColor=#123456',
      '',
    ].join('\r\n');

    expect(parseAccentColor(kdeGlobals)).toBe('#123456');
  });

  it('ignores a commented-out AccentColor', () => {
    const kdeGlobals = ['[General]', '#AccentColor=#ff8800', ''].join('\n');

    expect(parseAccentColor(kdeGlobals)).toBe(DEFAULT_ACCENT_COLOR);
  });
});
