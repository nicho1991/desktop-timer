export const DEFAULT_DOUBLE_CLICK_INTERVAL_MS = 400;

const INTEGER_PATTERN = /^\d+$/;

export function parseDoubleClickInterval(kdeGlobals: string): number {
  let section = '';
  let rawValue: string | undefined;

  for (const rawLine of kdeGlobals.split(/\r?\n/)) {
    const line = rawLine.trim();

    if (line === '' || line.startsWith('#') || line.startsWith(';')) {
      continue;
    }

    if (line.startsWith('[') && line.endsWith(']')) {
      section = line.slice(1, -1).trim();
      continue;
    }

    if (section !== 'KDE') {
      continue;
    }

    const equalsIndex = line.indexOf('=');
    if (equalsIndex === -1) {
      continue;
    }

    const key = line.slice(0, equalsIndex).trim();
    if (key === 'DoubleClickInterval') {
      rawValue = line.slice(equalsIndex + 1).trim();
    }
  }

  if (rawValue === undefined || !INTEGER_PATTERN.test(rawValue)) {
    return DEFAULT_DOUBLE_CLICK_INTERVAL_MS;
  }

  const interval = Number.parseInt(rawValue, 10);
  return interval > 0 ? interval : DEFAULT_DOUBLE_CLICK_INTERVAL_MS;
}
