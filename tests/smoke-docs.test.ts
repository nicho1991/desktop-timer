import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const rootDir = path.resolve(__dirname, '..');
const readme = readFileSync(path.join(rootDir, 'README.md'), 'utf8');
const smokeSource = readFileSync(path.join(rootDir, 'scripts', 'smoke.mjs'), 'utf8');

describe('smoke prerequisites and documented limits', () => {
  it('documents every required smoke prerequisite and fails loudly instead of skipping', () => {
    expect(readme).toContain('DISPLAY=:0 npm run smoke');
    expect(readme).toContain('libX11');
    expect(readme).toContain('libXtst');
    expect(readme).toContain('xprop');
    expect(readme).toContain('gdbus');
    expect(readme).toContain('org.kde.StatusNotifierWatcher');
    expect(readme).toMatch(/missing prerequisites fail/i);
    expect(smokeSource).toContain('checkPrerequisites');
    expect(smokeSource).toContain('formatSmokeSummary');
    expect(smokeSource).not.toContain('if (trayItemsBefore !== null)');
    expect(smokeSource).not.toContain('if (managedNames !== null)');
  });

  it('documents the tray Quit automation boundary and unmanaged stacking limitation', () => {
    expect(readme).toContain('dbusmenu');
    expect(readme).toMatch(/tray popup/i);
    expect(readme).toMatch(/override-redirect/i);
    expect(readme).toMatch(/unmanaged/i);
    expect(smokeSource).toContain('override-redirect');
  });
});
