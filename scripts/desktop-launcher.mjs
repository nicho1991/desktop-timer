import { spawnSync } from 'node:child_process';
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
  if (ICON_NAME === APP_ID) {
    return [];
  }
  const dataHome = userDataHome();
  return [path.join(dataHome, 'icons', 'hicolor', 'scalable', 'apps', `${APP_ID}.svg`)];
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
    const details = [result.stdout ?? '', result.stderr ?? '']
      .map((text) => text.trim())
      .filter((text) => text !== '')
      .join('\n');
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
      const details = [result.error?.message ?? '', result.stdout ?? '', result.stderr ?? '']
        .map((text) => text.trim())
        .filter((text) => text !== '')
        .join(' ');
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
    const details = [result.error?.message ?? '', result.stdout ?? '', result.stderr ?? '']
      .map((text) => text.trim())
      .filter((text) => text !== '')
      .join(' ');
    console.warn(
      `Could not refresh the GTK icon cache with gtk-update-icon-cache${details === '' ? '.' : `: ${details}`}`,
    );
    return;
  }
  console.log('Refreshed the GTK icon cache with gtk-update-icon-cache.');
}
