const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('lelekaDesktop', Object.freeze({
  platform: 'windows',
  signInWithBrowser: () => ipcRenderer.invoke('desktop:sign-in'),
  reconnect: () => ipcRenderer.invoke('desktop:reconnect'),
}));
