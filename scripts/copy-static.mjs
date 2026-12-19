import { cpSync, mkdirSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rendererSource = path.join(rootDir, 'src', 'renderer');
const rendererOutput = path.join(rootDir, 'dist', 'renderer');
const staticExtensions = ['.html', '.css', '.svg', '.png'];

mkdirSync(rendererOutput, { recursive: true });

for (const entry of readdirSync(rendererSource, { withFileTypes: true })) {
  if (!entry.isFile()) {
    continue;
  }
  if (staticExtensions.some((extension) => entry.name.endsWith(extension))) {
    cpSync(path.join(rendererSource, entry.name), path.join(rendererOutput, entry.name));
  }
}
