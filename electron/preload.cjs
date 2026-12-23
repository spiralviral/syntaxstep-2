const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('syntaxstepDesktop', Object.freeze({
  isDesktop: true,
  platform: process.platform,
}));
