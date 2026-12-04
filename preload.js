const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desktopAudio", {
  read: (name) => ipcRenderer.invoke("audio:read", name),
});
