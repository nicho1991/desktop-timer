import { app } from 'electron';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { formatRememberedPosition, parseRememberedPosition } from './position';
import type { Point } from '../shared/geometry';

const POSITION_FILE_NAME = 'position.json';

function positionFilePath(): string {
  return path.join(app.getPath('userData'), POSITION_FILE_NAME);
}

export function readRememberedPosition(): Point | null {
  try {
    return parseRememberedPosition(readFileSync(positionFilePath(), 'utf8'));
  } catch {
    return null;
  }
}

export function rememberPosition(position: Point): void {
  try {
    const filePath = positionFilePath();
    mkdirSync(path.dirname(filePath), { recursive: true });
    writeFileSync(filePath, formatRememberedPosition(position), 'utf8');
  } catch (error: unknown) {
    console.error('Failed to remember the Widget Position', error);
  }
}
