import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

import {
  APP_ID,
  APP_NAME,
  ICON_NAME,
  OZONE_PLATFORM_SWITCH,
  STARTUP_WM_CLASS,
  rootDir,
} from './project.mjs';

export { APP_ID, APP_NAME, ICON_NAME, OZONE_PLATFORM_SWITCH, STARTUP_WM_CLASS, rootDir };

export function userDataHome() {
  const configured = process.env.XDG_DATA_HOME;
  return configured !== undefined && configured !== ''
    ? configured
    : path.join(homedir(), '.local', 'share');
}

export function desktopEntryPaths() {
  const dataHome = userDataHome();
  return {
    entry: path.join(dataHome, 'applications', `${APP_ID}.desktop`),
    icon: path.join(dataHome, 'icons', 'hicolor', 'scalable', 'apps', `${ICON_NAME}.svg`),
    iconSource: path.join(rootDir, 'assets', `${ICON_NAME}.svg`),
  };
}

export function legacyIconPaths() {
  return ICON_NAME === APP_ID
    ? []
    : [path.join(userDataHome(), 'icons', 'hicolor', 'scalable', 'apps', `${APP_ID}.svg`)];
}

function failureDetails(parts, separator) {
  return parts
    .map((text) => text.trim())
    .filter((text) => text !== '')
    .join(separator);
}

export function escapeExecArgument(value) {
  const escaped = value.replace(/%/g, '%%').replace(/[\\"`$]/g, '\\$&');
  return `"${escaped}"`;
}

export function validateDesktopEntry(entryPath) {
  const result = spawnSync('desktop-file-validate', [entryPath], { encoding: 'utf8' });
  if (result.error?.code === 'ENOENT') {
    console.log('desktop-file-validate is not available; skipping validation.');
    return true;
  }
  if (result.error !== undefined) {
    console.error(`Could not run desktop-file-validate: ${result.error.message}`);
    return false;
  }
  if (result.status !== 0) {
    const details = failureDetails([result.stdout ?? '', result.stderr ?? ''], '\n');
    console.error(
      `desktop-file-validate reported an invalid desktop entry${details === '' ? '.' : `:\n${details}`}`,
    );
    return false;
  }
  console.log('Validated the desktop entry with desktop-file-validate.');
  return true;
}

export function refreshKdeMenuCache() {
  for (const tool of ['kbuildsycoca6', 'kbuildsycoca5']) {
    const result = spawnSync(tool, ['--noincremental'], { encoding: 'utf8' });
    if (result.error?.code === 'ENOENT') {
      continue;
    }
    if (result.error !== undefined || result.status !== 0) {
      const details = failureDetails(
        [result.error?.message ?? '', result.stdout ?? '', result.stderr ?? ''],
        ' ',
      );
      console.warn(
        `Could not refresh the KDE menu cache with ${tool}${details === '' ? '.' : `: ${details}`}`,
      );
      return;
    }
    console.log(`Refreshed the KDE menu cache with ${tool}.`);
    return;
  }
  console.log(
    'No KDE menu cache refresh tool (kbuildsycoca6 or kbuildsycoca5) is available; skipping the refresh.',
  );
}

export function refreshGtkIconCache() {
  const iconDir = path.join(userDataHome(), 'icons', 'hicolor');
  const result = spawnSync('gtk-update-icon-cache', ['--force', '--ignore-theme-index', iconDir], {
    encoding: 'utf8',
  });
  if (result.error?.code === 'ENOENT') {
    console.log('gtk-update-icon-cache is not available; skipping the GTK icon cache refresh.');
    return;
  }
  if (result.error !== undefined || result.status !== 0) {
    const details = failureDetails(
      [result.error?.message ?? '', result.stdout ?? '', result.stderr ?? ''],
      ' ',
    );
    console.warn(
      `Could not refresh the GTK icon cache with gtk-update-icon-cache${details === '' ? '.' : `: ${details}`}`,
    );
    return;
  }
  console.log('Refreshed the GTK icon cache with gtk-update-icon-cache.');
}

export const PLASMA_SHELL_UNIT = 'plasma-plasmashell.service';
// USER_HZ is fixed at 100 by the Linux ABI.
const LINUX_PROCESS_TICKS_PER_SECOND = 100;

function readBootTimeSeconds(procRoot) {
  try {
    const match = /^btime (\d+)$/m.exec(readFileSync(path.join(procRoot, 'stat'), 'utf8'));
    return match === null ? null : Number(match[1]);
  } catch {
    return null;
  }
}

function readProcessStartMs(procRoot, pid, bootSeconds) {
  try {
    const stat = readFileSync(path.join(procRoot, pid, 'stat'), 'utf8');
    const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
    const startTicks = Number(fields[19]);
    if (!Number.isFinite(startTicks)) {
      return null;
    }
    return bootSeconds * 1000 + (startTicks * 1000) / LINUX_PROCESS_TICKS_PER_SECOND;
  } catch {
    return null;
  }
}

function readProcessDataHome(procRoot, pid, systemHome) {
  try {
    const environ = readFileSync(path.join(procRoot, pid, 'environ'), 'utf8').split('\0');
    const read = (key) => {
      const entry = environ.find((variable) => variable.startsWith(`${key}=`));
      const value = entry?.slice(key.length + 1) ?? '';
      return value.length > 0 ? value : null;
    };
    const configured = read('XDG_DATA_HOME');
    if (configured !== null) {
      return configured;
    }
    const home = read('HOME') ?? systemHome;
    return home === null ? null : path.join(home, '.local', 'share');
  } catch {
    return null;
  }
}

function listPlasmaShells(procRoot, dataHome) {
  const bootSeconds = readBootTimeSeconds(procRoot);
  if (bootSeconds === null) {
    return [];
  }
  let pids;
  try {
    pids = readdirSync(procRoot).filter((entry) => /^\d+$/.test(entry));
  } catch {
    return [];
  }
  const shells = [];
  for (const pid of pids) {
    try {
      if (readFileSync(path.join(procRoot, pid, 'comm'), 'utf8').trim() !== 'plasmashell') {
        continue;
      }
      if (statSync(path.join(procRoot, pid)).uid !== process.getuid?.()) {
        continue;
      }
    } catch {
      continue;
    }
    const startMs = readProcessStartMs(procRoot, pid, bootSeconds);
    if (startMs !== null && readProcessDataHome(procRoot, pid, homedir()) === dataHome) {
      shells.push(startMs);
    }
  }
  return shells;
}

function iconDirectoryCreatedMs(iconDir, existedBefore) {
  try {
    const stats = statSync(iconDir);
    if (stats.birthtimeMs > 0) {
      return stats.birthtimeMs;
    }
  } catch {
    return null;
  }
  return existedBefore ? null : Date.now();
}

function restartPlasmaShell(env) {
  const active = spawnSync('systemctl', ['--user', 'is-active', PLASMA_SHELL_UNIT], {
    encoding: 'utf8',
    env,
    timeout: 10000,
  });
  if (active.error !== undefined || active.stdout.trim() !== 'active') {
    return 'unavailable';
  }
  const restart = spawnSync('systemctl', ['--user', 'restart', PLASMA_SHELL_UNIT], {
    stdio: 'ignore',
    env,
    timeout: 20000,
  });
  return restart.error === undefined && restart.status === 0 ? 'restarted' : 'failed';
}

// KIconLoader caches the hicolor subdirectory list, so a running shell misses new icon dirs.
export function refreshPlasmaShellIconCache({
  iconDir,
  existedBefore,
  dataHome,
  env = process.env,
  platform = process.platform,
  procRoot = '/proc',
}) {
  if (platform !== 'linux') {
    return 'unsupported';
  }
  const shells = listPlasmaShells(procRoot, dataHome);
  if (shells.length === 0) {
    return 'not-needed';
  }
  const createdMs = iconDirectoryCreatedMs(iconDir, existedBefore);
  if (createdMs === null) {
    return 'unknown';
  }
  if (!shells.some((startMs) => startMs < createdMs)) {
    return 'not-needed';
  }
  return restartPlasmaShell(env);
}

export function plasmaShellRefreshNotice(status) {
  if (status === 'restarted') {
    return 'Restarted the running Plasma shell so it scans the new icon directory.';
  }
  if (status === 'failed' || status === 'unavailable') {
    return `Running Plasma shell predates the icon directory; restart it to see the icon: systemctl --user restart ${PLASMA_SHELL_UNIT}`;
  }
  return null;
}
