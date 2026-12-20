import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

const rootDir = process.cwd();

interface UserEnvironment {
  readonly root: string;
  readonly xdgDataHome: string;
  readonly xdgConfigHome: string;
  readonly home: string;
  readonly bin: string;
  readonly env: NodeJS.ProcessEnv;
}

const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) {
    cleanup();
  }
});

function userEnvironment(): UserEnvironment {
  const root = mkdtempSync(path.join(tmpdir(), 'desktop-timer-install-'));
  cleanups.push(() => {
    rmSync(root, { recursive: true, force: true });
  });
  const xdgDataHome = path.join(root, 'data');
  const xdgConfigHome = path.join(root, 'config');
  const home = path.join(root, 'home');
  const bin = path.join(root, 'bin');
  mkdirSync(bin, { recursive: true });
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    HOME: home,
    XDG_DATA_HOME: xdgDataHome,
    XDG_CONFIG_HOME: xdgConfigHome,
    PATH: bin,
  };

  return { root, xdgDataHome, xdgConfigHome, home, bin, env };
}

function runDesktopScript(
  scriptName: 'install-desktop' | 'uninstall-desktop',
  env: NodeJS.ProcessEnv,
): { status: number | null; output: string } {
  const result = spawnSync(process.execPath, [path.join(rootDir, 'scripts', `${scriptName}.mjs`)], {
    cwd: rootDir,
    env,
    encoding: 'utf8',
  });

  return {
    status: result.status,
    output: `${result.stdout}${result.stderr}`,
  };
}

function electronBinaryPath(): string {
  const relativePath = readFileSync(
    path.join(rootDir, 'node_modules', 'electron', 'path.txt'),
    'utf8',
  ).trim();
  return path.resolve(rootDir, 'node_modules', 'electron', 'dist', relativePath);
}

const ICON_NAME = 'sitting-timer';

function desktopEntryPath(user: UserEnvironment): string {
  return path.join(user.xdgDataHome, 'applications', 'desktop-timer.desktop');
}

function iconPath(user: UserEnvironment): string {
  return path.join(user.xdgDataHome, 'icons', 'hicolor', 'scalable', 'apps', `${ICON_NAME}.svg`);
}

function legacyIconPath(user: UserEnvironment): string {
  return path.join(user.xdgDataHome, 'icons', 'hicolor', 'scalable', 'apps', 'desktop-timer.svg');
}

function iconCacheDir(user: UserEnvironment): string {
  return path.join(user.xdgDataHome, 'icons', 'hicolor');
}

function addExecutable(user: UserEnvironment, name: string, script: string): string {
  const toolPath = path.join(user.bin, name);
  writeFileSync(toolPath, `#!/bin/sh\n${script}\n`, 'utf8');
  chmodSync(toolPath, 0o755);
  return toolPath;
}

describe('install-desktop', () => {
  it('writes a KDE desktop entry that launches the local build with absolute paths', () => {
    const user = userEnvironment();

    const result = runDesktopScript('install-desktop', user.env);

    expect(result.status).toBe(0);
    const entryPath = desktopEntryPath(user);
    expect(existsSync(entryPath)).toBe(true);
    const lines = readFileSync(entryPath, 'utf8').split('\n');
    expect(lines).toContain('[Desktop Entry]');
    expect(lines).toContain('Type=Application');
    expect(lines).toContain('Name=Desktop Timer');
    expect(lines).toContain(`Icon=${iconPath(user)}`);
    expect(lines).toContain('Terminal=false');
    expect(lines).toContain('Categories=Utility;');
    expect(lines).toContain('StartupWMClass=Desktop Timer');
    const execLine = lines.find((line) => line.startsWith('Exec=')) ?? '';
    expect(execLine).toContain(electronBinaryPath());
    expect(execLine).toContain(rootDir);
    expect(execLine).toContain('--ozone-platform=x11');
    expect(existsSync(path.join(user.xdgConfigHome, 'autostart', 'desktop-timer.desktop'))).toBe(
      false,
    );
  });

  it('installs the application icon in the user hicolor scalable icon directory', () => {
    const user = userEnvironment();

    const result = runDesktopScript('install-desktop', user.env);

    expect(result.status).toBe(0);
    const installedIcon = iconPath(user);
    const sourceIcon = path.join(rootDir, 'assets', `${ICON_NAME}.svg`);
    expect(existsSync(sourceIcon)).toBe(true);
    expect(existsSync(installedIcon)).toBe(true);
    expect(readFileSync(installedIcon, 'utf8')).toBe(readFileSync(sourceIcon, 'utf8'));
    const svg = readFileSync(installedIcon, 'utf8');
    expect(svg).toContain('<svg');
    expect(svg).toContain('viewBox=');
    expect(svg).not.toContain('stroke-opacity');
  });

  it('ships the Widget Idle Circle with the Start icon as the application icon', () => {
    const svg = readFileSync(path.join(rootDir, 'assets', `${ICON_NAME}.svg`), 'utf8');

    expect(svg).toContain('<title>Desktop Timer</title>');
    expect(svg).toContain('<circle');
    expect(svg).toContain('fill="#fcfcfc"');
    expect(svg).toContain('stroke="#232629"');
    expect(svg).toContain('<polygon');
    expect(svg).toContain('fill="#3daee9"');
    expect(svg).not.toContain('<rect');
    expect(svg).not.toContain('stroke-opacity');
    expect(svg).not.toContain('<filter');
    expect(svg).not.toContain('<image');
    expect(svg).not.toContain('href');
  });

  it('points the launcher entry at the installed icon file instead of an icon theme name', () => {
    const user = userEnvironment();

    const result = runDesktopScript('install-desktop', user.env);

    expect(result.status).toBe(0);
    const iconLine = readFileSync(desktopEntryPath(user), 'utf8')
      .split('\n')
      .find((line) => line.startsWith('Icon='));
    const installedIcon = iconPath(user);
    expect(iconLine).toBe(`Icon=${installedIcon}`);
    expect(iconLine).not.toBe(`Icon=${ICON_NAME}`);
    expect(path.isAbsolute(installedIcon)).toBe(true);
    expect(existsSync(installedIcon)).toBe(true);
    const sourceIcon = path.join(rootDir, 'assets', `${ICON_NAME}.svg`);
    expect(readFileSync(installedIcon, 'utf8')).toBe(readFileSync(sourceIcon, 'utf8'));
  });

  it('keeps the installed icon inside the sandbox XDG_DATA_HOME so the live home is untouched', () => {
    const user = userEnvironment();

    const result = runDesktopScript('install-desktop', user.env);

    expect(result.status).toBe(0);
    const iconLine = readFileSync(desktopEntryPath(user), 'utf8')
      .split('\n')
      .find((line) => line.startsWith('Icon='));
    const referencedIcon = (iconLine ?? '').replace(/^Icon=/, '');
    expect(referencedIcon).not.toBe('');
    expect(path.resolve(referencedIcon).startsWith(user.xdgDataHome)).toBe(true);
    expect(existsSync(referencedIcon)).toBe(true);
    expect(referencedIcon).toBe(iconPath(user));
  });

  it('resolves the absolute installed icon path with kiconfinder6', (context) => {
    const user = userEnvironment();

    const result = runDesktopScript('install-desktop', user.env);

    expect(result.status).toBe(0);
    const installedIcon = iconPath(user);
    expect(existsSync(installedIcon)).toBe(true);
    const lookup = spawnSync('kiconfinder6', [installedIcon], {
      env: {
        PATH: process.env['PATH'],
        HOME: user.home,
        XDG_DATA_HOME: user.xdgDataHome,
        XDG_CONFIG_HOME: user.xdgConfigHome,
        XDG_RUNTIME_DIR: user.root,
        QT_QPA_PLATFORM: 'offscreen',
      },
      encoding: 'utf8',
    });
    if ((lookup.error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT') {
      context.skip();
      return;
    }
    expect(lookup.error).toBeUndefined();
    expect(lookup.stdout.trim()).toBe(installedIcon);
  });

  it('writes an entry the real desktop-file-validate accepts with an absolute Icon path', (context) => {
    const user = userEnvironment();

    const result = runDesktopScript('install-desktop', user.env);

    expect(result.status).toBe(0);
    const validate = spawnSync('desktop-file-validate', [desktopEntryPath(user)], {
      encoding: 'utf8',
    });
    if ((validate.error as NodeJS.ErrnoException | undefined)?.code === 'ENOENT') {
      context.skip();
      return;
    }
    expect(validate.error).toBeUndefined();
    expect(`${validate.stdout}${validate.stderr}`).toBe('');
    expect(validate.status).toBe(0);
  });

  it('validates the desktop entry when desktop-file-validate is available', () => {
    const user = userEnvironment();
    const logPath = path.join(user.root, 'validate.log');
    addExecutable(user, 'desktop-file-validate', 'printf \'%s\\n\' "$@" > "$VALIDATE_LOG"\nexit 0');

    const result = runDesktopScript('install-desktop', {
      ...user.env,
      VALIDATE_LOG: logPath,
    });

    expect(result.status).toBe(0);
    expect(readFileSync(logPath, 'utf8').trim()).toBe(desktopEntryPath(user));
  });

  it('reports an invalid desktop entry when desktop-file-validate rejects it', () => {
    const user = userEnvironment();
    addExecutable(user, 'desktop-file-validate', 'echo "error: invalid desktop entry" >&2\nexit 1');

    const result = runDesktopScript('install-desktop', user.env);

    expect(result.status).not.toBe(0);
    expect(result.output).toMatch(/invalid/i);
  });

  it('skips validation gracefully when desktop-file-validate is absent', () => {
    const user = userEnvironment();

    const result = runDesktopScript('install-desktop', user.env);

    expect(result.status).toBe(0);
    expect(result.output).not.toMatch(/invalid/i);
    expect(existsSync(desktopEntryPath(user))).toBe(true);
  });

  it('refreshes the KDE menu cache when kbuildsycoca6 is available', () => {
    const user = userEnvironment();
    const logPath = path.join(user.root, 'kbuildsycoca6.log');
    addExecutable(user, 'kbuildsycoca6', 'printf \'%s\\n\' "$@" > "$KBUILDSYCOCA_LOG"\nexit 0');

    const result = runDesktopScript('install-desktop', {
      ...user.env,
      KBUILDSYCOCA_LOG: logPath,
    });

    expect(result.status).toBe(0);
    expect(readFileSync(logPath, 'utf8')).toContain('--noincremental');
  });

  it('falls back to kbuildsycoca5 when kbuildsycoca6 is absent', () => {
    const user = userEnvironment();
    const logPath = path.join(user.root, 'kbuildsycoca5.log');
    addExecutable(user, 'kbuildsycoca5', 'printf \'%s\\n\' "$@" > "$KBUILDSYCOCA_LOG"\nexit 0');

    const result = runDesktopScript('install-desktop', {
      ...user.env,
      KBUILDSYCOCA_LOG: logPath,
    });

    expect(result.status).toBe(0);
    expect(readFileSync(logPath, 'utf8')).toContain('--noincremental');
  });

  it('skips the KDE menu cache refresh gracefully when no refresh tool is available', () => {
    const user = userEnvironment();

    const result = runDesktopScript('install-desktop', user.env);

    expect(result.status).toBe(0);
    expect(result.output).not.toMatch(/error/i);
  });

  it('refreshes the GTK icon cache for the hicolor directory when gtk-update-icon-cache is available', () => {
    const user = userEnvironment();
    const logPath = path.join(user.root, 'gtk-update-icon-cache.log');
    addExecutable(user, 'gtk-update-icon-cache', 'printf \'%s\\n\' "$@" > "$GTK_LOG"\nexit 0');

    const result = runDesktopScript('install-desktop', {
      ...user.env,
      GTK_LOG: logPath,
    });

    expect(result.status).toBe(0);
    expect(readFileSync(logPath, 'utf8')).toContain(iconCacheDir(user));
  });

  it('warns but keeps the install successful when gtk-update-icon-cache fails', () => {
    const user = userEnvironment();
    addExecutable(user, 'gtk-update-icon-cache', 'echo "cache failed" >&2\nexit 1');

    const result = runDesktopScript('install-desktop', user.env);

    expect(result.status).toBe(0);
    expect(result.output).toMatch(/could not refresh the GTK icon cache/i);
    expect(existsSync(desktopEntryPath(user))).toBe(true);
    expect(existsSync(iconPath(user))).toBe(true);
  });
});

describe('uninstall-desktop', () => {
  it('removes the launcher entry and icon and is safe to run when nothing is installed', () => {
    const user = userEnvironment();

    const firstUninstall = runDesktopScript('uninstall-desktop', user.env);
    expect(firstUninstall.status).toBe(0);
    expect(existsSync(desktopEntryPath(user))).toBe(false);
    expect(existsSync(iconPath(user))).toBe(false);

    const install = runDesktopScript('install-desktop', user.env);
    expect(install.status).toBe(0);
    expect(existsSync(desktopEntryPath(user))).toBe(true);
    expect(existsSync(iconPath(user))).toBe(true);
    const otherEntry = path.join(user.xdgDataHome, 'applications', 'another.desktop');
    const otherIcon = path.join(
      user.xdgDataHome,
      'icons',
      'hicolor',
      'scalable',
      'apps',
      'another.svg',
    );
    const legacyIcon = legacyIconPath(user);
    writeFileSync(otherEntry, 'untouched', 'utf8');
    writeFileSync(otherIcon, 'untouched', 'utf8');
    writeFileSync(legacyIcon, 'legacy', 'utf8');

    const uninstall = runDesktopScript('uninstall-desktop', user.env);
    expect(uninstall.status).toBe(0);
    expect(existsSync(desktopEntryPath(user))).toBe(false);
    expect(existsSync(iconPath(user))).toBe(false);
    expect(existsSync(legacyIcon)).toBe(false);
    expect(existsSync(otherEntry)).toBe(true);
    expect(existsSync(otherIcon)).toBe(true);

    const secondUninstall = runDesktopScript('uninstall-desktop', user.env);
    expect(secondUninstall.status).toBe(0);
  });

  it('removes the legacy desktop-timer.svg icon left by earlier installers', () => {
    const user = userEnvironment();
    const legacyIcon = legacyIconPath(user);
    mkdirSync(path.dirname(legacyIcon), { recursive: true });
    writeFileSync(legacyIcon, 'legacy', 'utf8');

    const result = runDesktopScript('uninstall-desktop', user.env);

    expect(result.status).toBe(0);
    expect(existsSync(legacyIcon)).toBe(false);
  });

  it('refreshes the GTK icon cache when it removes installed files', () => {
    const user = userEnvironment();
    const logPath = path.join(user.root, 'uninstall-gtk.log');
    addExecutable(user, 'gtk-update-icon-cache', 'printf \'%s\\n\' "$@" > "$GTK_LOG"\nexit 0');
    const legacyIcon = legacyIconPath(user);
    mkdirSync(path.dirname(legacyIcon), { recursive: true });
    writeFileSync(legacyIcon, 'legacy', 'utf8');

    const result = runDesktopScript('uninstall-desktop', { ...user.env, GTK_LOG: logPath });

    expect(result.status).toBe(0);
    expect(existsSync(legacyIcon)).toBe(false);
    expect(readFileSync(logPath, 'utf8')).toContain(iconCacheDir(user));
  });
});
