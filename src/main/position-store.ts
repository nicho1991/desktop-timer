import { app } from 'electron';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { formatRememberedPosition, parseRememberedPosition } from './position';
import type { Point } from '../shared/geometry';

const POSITION_FILE_NAME = 'position.json';

function positionFilePath(): string {
  return path.join(app.getPath('userData'), POSITION_FILE_NAME);
}

/** Reads the remembered Position, or nothing when there is none to read. */
export function readRememberedPosition(): Point | null {
  try {
    return parseRememberedPosition(readFileSync(positionFilePath(), 'utf8'));
  } catch {
    // There is no remembered Position yet, or it cannot be read; the Default
    // position applies.
    return null;
  }
}

/** Remembers where the Widget was left, writing only its Position. */
export function rememberPosition(position: Point): void {
  try {
    const filePath = positionFilePath();
    mkdirSync(path.dirname(filePath), { recursive: true });
    writeFileSync(filePath, formatRememberedPosition(position), 'utf8');
  } catch (error: unknown) {
    console.error('Failed to remember the Widget Position', error);
  }
}
