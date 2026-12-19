import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const rootDir = path.resolve(__dirname, '..');

describe('tray icon', () => {
  it('ships a PNG the Electron tray can load', () => {
    const icon = readFileSync(path.join(rootDir, 'assets', 'tray-icon.png'));

    expect(icon.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(icon.readUInt32BE(16)).toBe(icon.readUInt32BE(20));
    expect(icon.readUInt32BE(16)).toBeGreaterThanOrEqual(16);
  });

  it('is documented in the README with a way to quit the Widget', () => {
    const readme = readFileSync(path.join(rootDir, 'README.md'), 'utf8');

    expect(readme).not.toContain('no tray icon');
    expect(readme).toContain('system tray');
    expect(readme).toContain('Right-click the **Widget**');
    expect(readme).toContain('**Quit**');
  });
});
