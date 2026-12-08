const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("tabChrome", {
  newTab: (url) => ipcRenderer.invoke("tabs:new", url),
  activate: (id) => ipcRenderer.invoke("tabs:activate", id),
  close: (id) => ipcRenderer.invoke("tabs:close", id),
  reloadActive: () => ipcRenderer.invoke("tabs:reload-active"),
  onTabsUpdated: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on("tabs:updated", handler);
    return () => ipcRenderer.removeListener("tabs:updated", handler);
  },
});