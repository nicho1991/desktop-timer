import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const rootDir = path.resolve(__dirname, '..');
const adrPath = 'docs/adr/0002-two-window-input-shield-and-tray.md';

function read(relativePath: string): string {
  return readFileSync(path.join(rootDir, relativePath), 'utf8');
}

describe('domain documentation', () => {
  it('defines Tray, Quit, Morph, and the two-window input terms in the glossary', () => {
    const glossary = read('GLOSSARY.md');

    for (const term of [
      'Tray',
      'Dock',
      'Quit',
      'Morph',
      'Visual window',
      'Input window',
      'Click-through',
    ]) {
      expect(glossary).toContain(`**${term}**:`);
    }
    expect(glossary).toContain('whether the **Timer** is **Idle** or **Running**');
    expect(glossary).toContain('staying **Capsule**-shaped during a **Morph**');
  });

  it('uses the Morph term in the README and ADR-0003', () => {
    expect(read('README.md')).toContain('**Morph**');
    expect(read('docs/adr/0003-constant-size-windows-and-shape-only-input.md')).toContain(
      '**Morph**',
    );
  });

  it('documents the Dock pin flow and launcher icon name in the README', () => {
    const readme = read('README.md');

    expect(readme).toMatch(/\bpin\b/i);
    expect(readme).toContain('sitting-timer');
    expect(readme).toContain('**Dock**');
  });

  it('documents that the launcher entry references the installed icon file by absolute path', () => {
    const readme = read('README.md');

    expect(readme).toMatch(/Icon=\S*sitting-timer\.svg/);
    expect(readme).toMatch(/absolute path/i);
  });

  it('records the input shield and tray override in ADR-0002', () => {
    expect(existsSync(path.join(rootDir, adrPath))).toBe(true);
    const adr = read(adrPath);

    expect(adr).toContain('## Override of issue #2');
    expect(adr).toContain('## Rejected alternatives');
    expect(adr).toContain('## Known platform limits');
    expect(adr).toContain('setIgnoreMouseEvents');
    expect(adr).toContain('setShape');
    expect(adr).toContain('focusable');
  });

  it('points at the glossary and ADR-0002 from the README with the override note', () => {
    const readme = read('README.md');

    expect(readme).toContain('[GLOSSARY.md](GLOSSARY.md)');
    expect(readme).toContain(adrPath);
    expect(readme).toMatch(/override/i);
    expect(readme).not.toContain('no tray icon');
  });
});
