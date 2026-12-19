import { contextBridge, ipcRenderer } from 'electron';

import type { DesktopTimerBridge } from '../shared/bridge';

const ACCENT_REQUEST_CHANNEL = 'accent-color:get';
const RENDERER_READY_CHANNEL = 'renderer:ready';

const bridge: DesktopTimerBridge = {
  getAccentColor: async (): Promise<string> => {
    const accentColor: unknown = await ipcRenderer.invoke(ACCENT_REQUEST_CHANNEL);
    if (typeof accentColor !== 'string') {
      throw new Error('The main process returned an invalid Accent');
    }
    return accentColor;
  },
  notifyReady: (): void => {
    ipcRenderer.send(RENDERER_READY_CHANNEL);
  },
};

contextBridge.exposeInMainWorld('desktopTimer', bridge);
