import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';

import { OZONE_PLATFORM_SWITCH, rootDir } from './project.mjs';

const require = createRequire(path.join(rootDir, 'package.json'));
const electronBinary = require('electron');
if (typeof electronBinary !== 'string' || electronBinary === '') {
  throw new Error('Could not find the local Electron binary. Run npm install first.');
}

const result = spawnSync(electronBinary, [OZONE_PLATFORM_SWITCH, '.', ...process.argv.slice(2)], {
  cwd: rootDir,
  stdio: 'inherit',
});
if (result.error !== undefined) {
  throw result.error;
}
process.exitCode = result.status ?? 0;
