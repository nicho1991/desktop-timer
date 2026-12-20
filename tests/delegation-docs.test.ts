import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const rootDir = path.resolve(__dirname, '..');
const delegationPath = '../docs/agents/delegation.md';
const hasDelegation = existsSync(path.join(rootDir, delegationPath));

function read(relativePath: string): string {
  return readFileSync(path.join(rootDir, relativePath), 'utf8');
}

describe('delegation documentation', () => {
  it('points at the delegation guide from AGENTS.md', () => {
    const agents = read('AGENTS.md');

    expect(agents).toContain(delegationPath);
    expect(agents).toMatch(/20 min/i);
    expect(agents).toMatch(/30 min/i);
    expect(agents).toMatch(/stop once acceptance criteria are green/i);
    expect(agents).toMatch(/status file/i);
    expect(agents).toMatch(/never discard partial work/i);
    expect(agents).toMatch(/recovery owner/i);
    expect(agents).toMatch(/compressed/i);
  });

  it.skipIf(!hasDelegation)('defines the time box, checkpoint, and stop-at-green rules', () => {
    const delegation = read(delegationPath);

    expect(delegation).toMatch(/~20 minutes/i);
    expect(delegation).toMatch(/before 30 minutes/i);
    expect(delegation).toMatch(/Stop at green/i);
    expect(delegation).toMatch(/commit WIP/i);
    expect(delegation).toMatch(/status file/i);
    expect(delegation).toMatch(/open-ended probing/i);
    expect(delegation).toMatch(/Split large work before dispatch/i);
  });

  it.skipIf(!hasDelegation)('documents timeout recovery and parent context limits', () => {
    const delegation = read(delegationPath);

    expect(delegation).toMatch(/uncommitted changes/i);
    expect(delegation).toMatch(/Never discard partial work/i);
    expect(delegation).toMatch(/recovery owner/i);
    expect(delegation).toMatch(/Cap direct diagnostic reads/i);
    expect(delegation).toMatch(/compressed brief/i);
  });
});
