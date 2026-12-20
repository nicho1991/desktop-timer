import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

const rootDir = path.resolve(__dirname, '..');
const PLASMA_SHELL_UNIT = 'plasma-plasmashell.service';
const RESTART_COMMAND = `systemctl --user restart ${PLASMA_SHELL_UNIT}`;

interface ShellRefreshOptions {
  readonly iconDir: string;
  readonly existedBefore: boolean;
  readonly dataHome: string;
  readonly env?: NodeJS.ProcessEnv;
  readonly platform?: NodeJS.Platform;
  readonly procRoot?: string;
}

interface DesktopLauncherModule {
  refreshPlasmaShellIconCache(options: ShellRefreshOptions): string;
  plasmaShellRefreshNotice(status: string): string | null;
}

let launcher: DesktopLauncherModule;

beforeAll(async () => {
  const modulePath = path.join(rootDir, 'scripts', 'desktop-launcher.mjs');
  launcher = (await import(pathToFileURL(modulePath).href)) as DesktopLauncherModule;
});

const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) {
    cleanup();
  }
});

function tempDir(prefix: string): string {
  const dir = mkdtempSync(path.join(tmpdir(), prefix));
  cleanups.push(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  return dir;
}

interface FakeShellSpec {
  readonly pid: number;
  readonly comm?: string;
  readonly startMs: number;
  readonly environ: Readonly<Record<string, string>>;
}

function createFakeProc(shells: readonly FakeShellSpec[]): string {
  const procRoot = tempDir('plasma-proc-');
  const bootSeconds = Math.floor(Date.now() / 1000) - 86_400;
  const statLines = ['cpu  0 0 0 0 0 0 0 0 0 0', `btime ${String(bootSeconds)}`, 'processes 1'];
  writeFileSync(path.join(procRoot, 'stat'), `${statLines.join('\n')}\n`, 'utf8');
  for (const shell of shells) {
    const pidDir = path.join(procRoot, String(shell.pid));
    mkdirSync(pidDir, { recursive: true });
    writeFileSync(path.join(pidDir, 'comm'), `${shell.comm ?? 'plasmashell'}\n`, 'utf8');
    const startTicks = Math.round((shell.startMs - bootSeconds * 1000) / 10);
    const fields = Array.from({ length: 20 }, (_, index) =>
      index === 19 ? String(startTicks) : '0',
    );
    writeFileSync(
      path.join(pidDir, 'stat'),
      `${String(shell.pid)} (plasmashell) ${fields.join(' ')}\n`,
      'utf8',
    );
    const environ = Object.entries(shell.environ)
      .map(([key, value]) => `${key}=${value}\0`)
      .join('');
    writeFileSync(path.join(pidDir, 'environ'), environ, 'utf8');
  }
  return procRoot;
}

interface FakeSystemctlOptions {
  readonly isActive?: string;
  readonly isActiveExit?: number;
  readonly restartExit?: number;
}

interface FakeSystemctl {
  readonly env: NodeJS.ProcessEnv;
  readonly logPath: string;
}

function createFakeSystemctl(options: FakeSystemctlOptions = {}): FakeSystemctl {
  const binDir = tempDir('plasma-bin-');
  const logPath = path.join(binDir, 'systemctl.log');
  const script = [
    '#!/bin/sh',
    `printf '%s\\n' "$*" >> '${logPath}'`,
    'if [ "$2" = "is-active" ]; then',
    `  printf '%s\\n' '${options.isActive ?? 'active'}'`,
    `  exit ${String(options.isActiveExit ?? 0)}`,
    'fi',
    `exit ${String(options.restartExit ?? 0)}`,
  ].join('\n');
  const toolPath = path.join(binDir, 'systemctl');
  writeFileSync(toolPath, `${script}\n`, 'utf8');
  chmodSync(toolPath, 0o755);
  return { env: { PATH: binDir }, logPath };
}

function readSystemctlLog(systemctl: FakeSystemctl): string {
  try {
    return readFileSync(systemctl.logPath, 'utf8');
  } catch {
    return '';
  }
}

interface InstalledDataHome {
  readonly dataHome: string;
  readonly iconDir: string;
}

function createDataHome(): InstalledDataHome {
  const dataHome = tempDir('plasma-data-');
  const iconDir = path.join(dataHome, 'icons', 'hicolor', 'scalable', 'apps');
  mkdirSync(iconDir, { recursive: true });
  return { dataHome, iconDir };
}

describe('refreshPlasmaShellIconCache', () => {
  it('restarts the shell when it started before the icon directory was created', () => {
    const { dataHome, iconDir } = createDataHome();
    const systemctl = createFakeSystemctl();
    const procRoot = createFakeProc([
      { pid: 4100, startMs: Date.now() - 60_000, environ: { XDG_DATA_HOME: dataHome } },
    ]);

    const status = launcher.refreshPlasmaShellIconCache({
      iconDir,
      existedBefore: false,
      dataHome,
      env: systemctl.env,
      platform: 'linux',
      procRoot,
    });

    expect(status).toBe('restarted');
    const log = readSystemctlLog(systemctl);
    expect(log).toContain(`--user is-active ${PLASMA_SHELL_UNIT}`);
    expect(log).toContain(`--user restart ${PLASMA_SHELL_UNIT}`);
  });

  it('leaves the shell alone when it started after the icon directory existed', () => {
    const { dataHome, iconDir } = createDataHome();
    const systemctl = createFakeSystemctl();
    const procRoot = createFakeProc([
      { pid: 4101, startMs: Date.now() + 60_000, environ: { XDG_DATA_HOME: dataHome } },
    ]);

    const status = launcher.refreshPlasmaShellIconCache({
      iconDir,
      existedBefore: true,
      dataHome,
      env: systemctl.env,
      platform: 'linux',
      procRoot,
    });

    expect(status).toBe('not-needed');
    expect(readSystemctlLog(systemctl)).toBe('');
  });

  it('matches a shell whose data home comes from HOME when XDG_DATA_HOME is unset', () => {
    const home = tempDir('plasma-home-');
    const dataHome = path.join(home, '.local', 'share');
    const iconDir = path.join(dataHome, 'icons', 'hicolor', 'scalable', 'apps');
    mkdirSync(iconDir, { recursive: true });
    const systemctl = createFakeSystemctl();
    const procRoot = createFakeProc([
      { pid: 4102, startMs: Date.now() - 60_000, environ: { HOME: home } },
    ]);

    const status = launcher.refreshPlasmaShellIconCache({
      iconDir,
      existedBefore: false,
      dataHome,
      env: systemctl.env,
      platform: 'linux',
      procRoot,
    });

    expect(status).toBe('restarted');
  });

  it('does not restart a shell that reads a different data home', () => {
    const { dataHome, iconDir } = createDataHome();
    const otherDataHome = tempDir('plasma-other-data-');
    const systemctl = createFakeSystemctl();
    const procRoot = createFakeProc([
      { pid: 4103, startMs: Date.now() - 60_000, environ: { XDG_DATA_HOME: otherDataHome } },
    ]);

    const status = launcher.refreshPlasmaShellIconCache({
      iconDir,
      existedBefore: false,
      dataHome,
      env: systemctl.env,
      platform: 'linux',
      procRoot,
    });

    expect(status).toBe('not-needed');
    expect(readSystemctlLog(systemctl)).toBe('');
  });

  it('ignores processes that are not plasmashell', () => {
    const { dataHome, iconDir } = createDataHome();
    const systemctl = createFakeSystemctl();
    const procRoot = createFakeProc([
      {
        pid: 4104,
        comm: 'plasmashell-helper',
        startMs: Date.now() - 60_000,
        environ: { XDG_DATA_HOME: dataHome },
      },
    ]);

    const status = launcher.refreshPlasmaShellIconCache({
      iconDir,
      existedBefore: false,
      dataHome,
      env: systemctl.env,
      platform: 'linux',
      procRoot,
    });

    expect(status).toBe('not-needed');
    expect(readSystemctlLog(systemctl)).toBe('');
  });

  it('reports unavailable when systemctl is missing', () => {
    const { dataHome, iconDir } = createDataHome();
    const procRoot = createFakeProc([
      { pid: 4105, startMs: Date.now() - 60_000, environ: { XDG_DATA_HOME: dataHome } },
    ]);

    const status = launcher.refreshPlasmaShellIconCache({
      iconDir,
      existedBefore: false,
      dataHome,
      env: { PATH: tempDir('plasma-empty-bin-') },
      platform: 'linux',
      procRoot,
    });

    expect(status).toBe('unavailable');
  });

  it('reports unavailable without restarting when the shell unit is not active', () => {
    const { dataHome, iconDir } = createDataHome();
    const systemctl = createFakeSystemctl({ isActive: 'inactive', isActiveExit: 3 });
    const procRoot = createFakeProc([
      { pid: 4106, startMs: Date.now() - 60_000, environ: { XDG_DATA_HOME: dataHome } },
    ]);

    const status = launcher.refreshPlasmaShellIconCache({
      iconDir,
      existedBefore: false,
      dataHome,
      env: systemctl.env,
      platform: 'linux',
      procRoot,
    });

    expect(status).toBe('unavailable');
    expect(readSystemctlLog(systemctl)).not.toContain('--user restart');
  });

  it('reports failed when the restart command fails', () => {
    const { dataHome, iconDir } = createDataHome();
    const systemctl = createFakeSystemctl({ restartExit: 1 });
    const procRoot = createFakeProc([
      { pid: 4107, startMs: Date.now() - 60_000, environ: { XDG_DATA_HOME: dataHome } },
    ]);

    const status = launcher.refreshPlasmaShellIconCache({
      iconDir,
      existedBefore: false,
      dataHome,
      env: systemctl.env,
      platform: 'linux',
      procRoot,
    });

    expect(status).toBe('failed');
    expect(readSystemctlLog(systemctl)).toContain(`--user restart ${PLASMA_SHELL_UNIT}`);
  });

  it('does nothing on non-Linux platforms', () => {
    const { dataHome, iconDir } = createDataHome();
    const systemctl = createFakeSystemctl();
    const procRoot = createFakeProc([
      { pid: 4108, startMs: Date.now() - 60_000, environ: { XDG_DATA_HOME: dataHome } },
    ]);

    const status = launcher.refreshPlasmaShellIconCache({
      iconDir,
      existedBefore: false,
      dataHome,
      env: systemctl.env,
      platform: 'darwin',
      procRoot,
    });

    expect(status).toBe('unsupported');
    expect(readSystemctlLog(systemctl)).toBe('');
  });

  it('does nothing when the icon directory cannot be inspected', () => {
    const dataHome = tempDir('plasma-missing-data-');
    const systemctl = createFakeSystemctl();
    const procRoot = createFakeProc([
      { pid: 4109, startMs: Date.now() - 60_000, environ: { XDG_DATA_HOME: dataHome } },
    ]);

    const status = launcher.refreshPlasmaShellIconCache({
      iconDir: path.join(dataHome, 'missing-icons'),
      existedBefore: true,
      dataHome,
      env: systemctl.env,
      platform: 'linux',
      procRoot,
    });

    expect(status).toBe('unknown');
    expect(readSystemctlLog(systemctl)).toBe('');
  });
});

describe('plasmaShellRefreshNotice', () => {
  it('explains a successful restart', () => {
    expect(launcher.plasmaShellRefreshNotice('restarted')).toMatch(
      /restarted the running Plasma shell/i,
    );
  });

  it('prints the manual restart command when the restart failed or is unavailable', () => {
    for (const status of ['failed', 'unavailable']) {
      expect(launcher.plasmaShellRefreshNotice(status)).toContain(RESTART_COMMAND);
    }
  });

  it('stays quiet when no restart was needed', () => {
    for (const status of ['not-needed', 'unsupported', 'unknown']) {
      expect(launcher.plasmaShellRefreshNotice(status)).toBeNull();
    }
  });
});
