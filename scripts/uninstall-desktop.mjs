import { existsSync, rmSync } from 'node:fs';

import {
  desktopEntryPaths,
  legacyIconPaths,
  refreshGtkIconCache,
  refreshKdeMenuCache,
} from './desktop-launcher.mjs';

function main() {
  const paths = desktopEntryPaths();
  const installedFiles = [
    ['launcher entry', paths.entry],
    ['application icon', paths.icon],
    ...legacyIconPaths().map((legacyIcon) => ['legacy application icon', legacyIcon]),
  ];
  const removed = [];

  for (const [description, filePath] of installedFiles) {
    if (existsSync(filePath)) {
      rmSync(filePath, { force: true });
      removed.push(description);
    }
  }

  if (removed.length === 0) {
    console.log('Nothing to remove: the Desktop Timer launcher entry and icon are not installed.');
    return;
  }

  console.log(`Removed the Desktop Timer ${removed.join(' and ')}.`);
  refreshKdeMenuCache();
  refreshGtkIconCache();
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
