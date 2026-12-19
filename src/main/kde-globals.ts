import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

/** Reads the user's KDE configuration, or empty text when it is unavailable. */
export function readKdeGlobals(): string {
  try {
    return readFileSync(path.join(homedir(), '.config', 'kdeglobals'), 'utf8');
  } catch {
    return '';
  }
}

/**
 * Reads the last value of a key in an INI group, or nothing when the group or
 * key is absent. Comments and lines outside the requested group are ignored.
 */
export function readKdeGlobalsValue(
  text: string,
  wantedSection: string,
  wantedKey: string,
): string | undefined {
  let section = '';
  let rawValue: string | undefined;

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();

    if (line === '' || line.startsWith('#') || line.startsWith(';')) {
      continue;
    }

    if (line.startsWith('[') && line.endsWith(']')) {
      section = line.slice(1, -1).trim();
      continue;
    }

    if (section !== wantedSection) {
      continue;
    }

    const equalsIndex = line.indexOf('=');
    if (equalsIndex === -1) {
      continue;
    }

    const key = line.slice(0, equalsIndex).trim();
    if (key === wantedKey) {
      rawValue = line.slice(equalsIndex + 1).trim();
    }
  }

  return rawValue;
}
