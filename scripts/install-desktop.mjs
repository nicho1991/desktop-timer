import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

import {
  APP_NAME,
  OZONE_PLATFORM_SWITCH,
  STARTUP_WM_CLASS,
  desktopEntryPaths,
  escapeExecArgument,
  plasmaShellRefreshNotice,
  refreshGtkIconCache,
  refreshKdeMenuCache,
  refreshPlasmaShellIconCache,
  rootDir,
  userDataHome,
  validateDesktopEntry,
} from './desktop-launcher.mjs';

const require = createRequire(path.join(rootDir, 'package.json'));

function localElectronBinary() {
  const electronBinary = require('electron');
  if (typeof electronBinary !== 'string' || electronBinary === '') {
    throw new Error('Could not find the local Electron binary. Run npm install first.');
  }
  return electronBinary;
}

function desktopEntry(electronBinary, iconPath) {
  const exec = [
    escapeExecArgument(electronBinary),
    OZONE_PLATFORM_SWITCH,
    escapeExecArgument(rootDir),
  ].join(' ');

  return [
    '[Desktop Entry]',
    'Type=Application',
    'Version=1.0',
    `Name=${APP_NAME}`,
    'Comment=Always-on-top desktop Widget that tracks how long you have been sitting.',
    `Exec=${exec}`,
    // Absolute icon path so KDE reads the installed SVG directly; see README.
    `Icon=${iconPath}`,
    'Terminal=false',
    'Categories=Utility;',
    'StartupNotify=false',
    `StartupWMClass=${STARTUP_WM_CLASS}`,
    '',
  ].join('\n');
}

function main() {
  const paths = desktopEntryPaths();
  if (!existsSync(paths.iconSource)) {
    throw new Error(`The application icon is missing: ${paths.iconSource}`);
  }
  const iconDir = path.dirname(paths.icon);
  const iconDirExisted = existsSync(iconDir);
  mkdirSync(path.dirname(paths.entry), { recursive: true });
  writeFileSync(paths.entry, desktopEntry(localElectronBinary(), paths.icon), 'utf8');
  mkdirSync(iconDir, { recursive: true });
  copyFileSync(paths.iconSource, paths.icon);
  if (!validateDesktopEntry(paths.entry)) {
    rmSync(paths.entry, { force: true });
    rmSync(paths.icon, { force: true });
    process.exitCode = 1;
    return;
  }
  refreshKdeMenuCache();
  refreshGtkIconCache();
  const shellRefresh = refreshPlasmaShellIconCache({
    iconDir,
    existedBefore: iconDirExisted,
    dataHome: userDataHome(),
  });
  const notice = plasmaShellRefreshNotice(shellRefresh);
  if (notice !== null) {
    console.log(notice);
  }
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
