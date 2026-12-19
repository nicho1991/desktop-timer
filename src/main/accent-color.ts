import { DEFAULT_ACCENT_COLOR } from '../shared/defaults';
import { readKdeGlobalsValue } from './kde-globals';

export { DEFAULT_ACCENT_COLOR } from '../shared/defaults';

const HEX_COLOR_PATTERN = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;
const RGB_TRIPLET_PATTERN = /^(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})$/;

function normalizeAccentValue(value: string): string | undefined {
  const trimmed = value.trim();

  if (HEX_COLOR_PATTERN.test(trimmed)) {
    const hex = trimmed.slice(1).toLowerCase();
    return hex.length === 3
      ? `#${hex.replace(/./g, (character) => character + character)}`
      : `#${hex}`;
  }

  const match = RGB_TRIPLET_PATTERN.exec(trimmed);
  if (match === null) {
    return undefined;
  }

  const red = Number.parseInt(match[1] ?? '', 10);
  const green = Number.parseInt(match[2] ?? '', 10);
  const blue = Number.parseInt(match[3] ?? '', 10);
  const channels = [red, green, blue];

  if (channels.some((channel) => channel < 0 || channel > 255)) {
    return undefined;
  }

  return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

export function parseAccentColor(kdeGlobals: string): string {
  const rawValue = readKdeGlobalsValue(kdeGlobals, 'General', 'AccentColor');

  if (rawValue === undefined) {
    return DEFAULT_ACCENT_COLOR;
  }

  return normalizeAccentValue(rawValue) ?? DEFAULT_ACCENT_COLOR;
}
