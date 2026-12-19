import { cpSync, mkdirSync, readdirSync } from 'node:fs';
import path from 'node:path';

import { rootDir } from './project.mjs';
const staticExtensions = ['.html', '.css', '.svg', '.png'];
const staticSources = [
  { source: path.join(rootDir, 'src', 'renderer'), output: path.join(rootDir, 'dist', 'renderer') },
  {
    source: path.join(rootDir, 'src', 'input'),
    output: path.join(rootDir, 'dist', 'renderer', 'input'),
  },
];

for (const { source, output } of staticSources) {
  mkdirSync(output, { recursive: true });
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    if (!entry.isFile()) {
      continue;
    }
    if (staticExtensions.some((extension) => entry.name.endsWith(extension))) {
      cpSync(path.join(source, entry.name), path.join(output, entry.name));
    }
  }
}
