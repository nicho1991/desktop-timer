import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { beforeAll, describe, expect, it } from 'vitest';

interface SmokeSupport {
  findMenuItemIdByLabel(layout: string, label: string): number | null;
  formatPrerequisiteFailure(problems: readonly string[]): string;
  formatSmokeSummary(summary: {
    ran: readonly string[];
    skipped: readonly string[];
    limitations: readonly string[];
  }): string;
  parseStatusNotifierItems(output: string): string[];
  parseStatusNotifierMenuPath(output: string): string | null;
}

const rootDir = path.resolve(__dirname, '..');
let support: SmokeSupport;

beforeAll(async () => {
  const modulePath = path.join(rootDir, 'scripts', 'smoke-support.mjs');
  support = (await import(pathToFileURL(modulePath).href)) as SmokeSupport;
});

describe('smoke support', () => {
  it('parses StatusNotifierItem addresses from the watcher output', () => {
    const output =
      "(<[':1.75/StatusNotifierItem', ':1.207/StatusNotifierItem', 'org.freedesktop.StatusNotifierItem-120793-1/StatusNotifierItem']>,)";

    expect(support.parseStatusNotifierItems(output)).toEqual([
      ':1.75/StatusNotifierItem',
      ':1.207/StatusNotifierItem',
      'org.freedesktop.StatusNotifierItem-120793-1/StatusNotifierItem',
    ]);
  });

  it('parses the dbusmenu object path from the StatusNotifierItem Menu property', () => {
    expect(support.parseStatusNotifierMenuPath("(<objectpath '/MenuBar'>,)")).toBe('/MenuBar');
    expect(support.parseStatusNotifierMenuPath("(<objectpath '/'>,)")).toBeNull();
    expect(support.parseStatusNotifierMenuPath('(@o null,)')).toBeNull();
  });

  it('finds the Quit item in a flat or nested dbusmenu layout', () => {
    const flatLayout =
      "(uint32 3, (0, {'children-display': <'submenu'>}, [<(1, {'label': <'Reset Bridge'>}, @av [])>, <(2, {'label': <'Quit'>}, @av [])>]))";
    const nestedLayout =
      "(uint32 3, (0, {'children-display': <'submenu'>}, [<(1, {'label': <'More'>, 'children-display': <'submenu'>}, [<(3, {'label': <'_Quit'>, 'enabled': <true>}, @av [])>])>, <(2, {'label': <'About'>}, @av [])>]))";

    expect(support.findMenuItemIdByLabel(flatLayout, 'Quit')).toBe(2);
    expect(support.findMenuItemIdByLabel(nestedLayout, 'Quit')).toBe(3);
    expect(support.findMenuItemIdByLabel(flatLayout, 'Reset')).toBeNull();
  });

  it('formats prerequisite failures with each exact missing item', () => {
    const message = support.formatPrerequisiteFailure([
      'DISPLAY is not set (run with e.g. DISPLAY=:0 npm run smoke)',
      'xprop is not on PATH',
      'org.kde.StatusNotifierWatcher is not available on the session bus',
    ]);

    expect(message).toContain('Missing smoke prerequisites:');
    expect(message).toContain('DISPLAY is not set');
    expect(message).toContain('xprop is not on PATH');
    expect(message).toContain('org.kde.StatusNotifierWatcher is not available');
  });

  it('prints an explicit ran/skipped summary and known limitations', () => {
    const summary = support.formatSmokeSummary({
      ran: ['prerequisites verified', 'tray menu Quit exited cleanly'],
      skipped: [],
      limitations: ['An override-redirect window can still cover the Widget.'],
    });

    expect(summary).toContain('Smoke summary: 2 ran, 0 skipped.');
    expect(summary).toContain('ran: prerequisites verified');
    expect(summary).toContain('ran: tray menu Quit exited cleanly');
    expect(summary).toContain('skipped: none (required checks never skip)');
    expect(summary).toContain('Known limitations (not covered by this smoke check):');
    expect(summary).toContain('override-redirect');
  });
});
