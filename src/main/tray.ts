import { app, Menu, Tray, nativeImage } from 'electron';
import path from 'node:path';

let tray: Tray | null = null;

export function createTray(): void {
  if (tray !== null) {
    return;
  }

  const icon = nativeImage.createFromPath(
    path.join(__dirname, '..', '..', 'assets', 'tray-icon.png'),
  );
  if (icon.isEmpty()) {
    throw new Error('The tray icon could not be loaded');
  }

  tray = new Tray(icon);
  tray.setToolTip('Desktop Timer');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: 'Quit',
        click: () => {
          app.quit();
        },
      },
    ]),
  );
}

export function destroyTray(): void {
  tray?.destroy();
  tray = null;
}
