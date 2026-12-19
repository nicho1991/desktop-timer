import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const rootDir = path.resolve(__dirname, '..');

function read(relativePath: string): string {
  return readFileSync(path.join(rootDir, relativePath), 'utf8');
}

describe('live desktop handoff guidance', () => {
  it('requires an explicit handoff before live desktop GUI tests in AGENTS.md', () => {
    const agents = read('AGENTS.md');

    expect(agents).toContain('## Live desktop handoff');
    expect(agents).toContain('DISPLAY=:0 npm run smoke');
    expect(agents).toContain('XTest');
    expect(agents).toMatch(/ask[^.]*permission/i);
    expect(agents).toMatch(/explicit handoff/i);
    expect(agents).toMatch(/wait/i);
    expect(agents).toMatch(/moves? or clicks?|move\/click/i);
    expect(agents).toMatch(/typ(e|es|ing)/i);
    expect(agents).toMatch(/helper apps|extra windows/i);
    expect(agents).toMatch(/focus/i);
    expect(agents).toMatch(/screenshots?/i);
    expect(agents).toMatch(/headless/i);
    expect(agents).toMatch(/builds?.*typecheck.*lint.*unit tests?.*static checks?/i);
    expect(agents).toContain('Xvfb');
  });

  it('documents the ask-first / explicit handoff rule in verification guidance', () => {
    const verification = read('docs/agents/verification.md');

    expect(verification).toMatch(/explicit handoff/i);
    expect(verification).toContain('DISPLAY=:0 npm run smoke');
    expect(verification).toContain('XTest');
    expect(verification).toMatch(/ask[^.]*permission/i);
    expect(verification).toMatch(/wait/i);
    expect(verification).toMatch(/helper apps|extra windows/i);
    expect(verification).toMatch(/focus/i);
    expect(verification).toMatch(/screenshots?/i);
    expect(verification).toMatch(/briefs?/i);
    expect(verification).toContain('Xvfb');
  });

  it('warns in the README and PR template that live-display smoke needs permission', () => {
    const readme = read('README.md');
    const template = read('.github/PULL_REQUEST_TEMPLATE.md');

    expect(readme).toMatch(/explicit handoff/i);
    expect(readme).toContain('DISPLAY=:0 npm run smoke');
    expect(readme).toMatch(/real X11 input|XTest/);
    expect(readme).toMatch(/live desktop/i);
    expect(readme).toMatch(/permission/i);

    expect(template).toMatch(/explicit handoff/i);
    expect(template).toMatch(/permission/i);
    expect(template).toContain('DISPLAY=:0 npm run smoke');
  });
});
