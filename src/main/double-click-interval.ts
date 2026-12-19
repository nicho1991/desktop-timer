import { DEFAULT_DOUBLE_CLICK_INTERVAL_MS } from '../shared/defaults';
import { readKdeGlobalsValue } from './kde-globals';

export { DEFAULT_DOUBLE_CLICK_INTERVAL_MS } from '../shared/defaults';

const INTEGER_PATTERN = /^\d+$/;

export function parseDoubleClickInterval(kdeGlobals: string): number {
  const rawValue = readKdeGlobalsValue(kdeGlobals, 'KDE', 'DoubleClickInterval');

  if (rawValue === undefined || !INTEGER_PATTERN.test(rawValue)) {
    return DEFAULT_DOUBLE_CLICK_INTERVAL_MS;
  }

  const interval = Number.parseInt(rawValue, 10);
  return interval > 0 ? interval : DEFAULT_DOUBLE_CLICK_INTERVAL_MS;
}
