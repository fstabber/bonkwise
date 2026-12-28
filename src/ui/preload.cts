// The only way from the app to the page of the overlay.
import electron = require('electron');

import type { OverlayApi, PageMessages } from '../core/advice.ts';

const listen =
  <C extends keyof PageMessages>(channel: C) =>
  (listener: (message: PageMessages[C]) => void) => {
    electron.ipcRenderer.on(channel, (_event, message: PageMessages[C]) => listener(message));
  };
const api: OverlayApi = { onAdvice: listen('advice'), onFont: listen('font') };
electron.contextBridge.exposeInMainWorld('overlay', api);
