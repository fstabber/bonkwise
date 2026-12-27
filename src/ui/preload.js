'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('overlay', { onAdvice: f => ipcRenderer.on('advice', (e, a) => f(a)) });
