import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const appConfigPath = path.join(rootDir, 'src', 'shared', 'app-config.json');
const appConfig = JSON.parse(readFileSync(appConfigPath, 'utf8'));

export const APP_ID = appConfig.appId;
export const ICON_NAME = appConfig.iconName;
export const APP_NAME = appConfig.appName;
export const STARTUP_WM_CLASS = appConfig.appName;
export const OZONE_PLATFORM_SWITCH = `--ozone-platform=${appConfig.ozonePlatform}`;
