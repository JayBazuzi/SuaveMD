const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("suave", {
  sendDocument: (markdown) => ipcRenderer.send("ai:document", markdown),
  sendInstruction: (instruction) => ipcRenderer.send("ai:instruction", instruction),
  onReplace: (listener) => ipcRenderer.on("ai:replace", (_event, change) => listener(change)),
  onUpdateReady: (listener) => ipcRenderer.on("update:ready", (_event, version) => listener(version)),
  files: {
    open: () => ipcRenderer.invoke("file:open"),
    startup: () => ipcRenderer.invoke("file:startup"),
    read: (file) => ipcRenderer.invoke("file:read", file),
    save: (file, text) => ipcRenderer.invoke("file:save", file, text),
    saveAs: (name, text) => ipcRenderer.invoke("file:saveAs", name, text),
    saveSync: (file, text) => ipcRenderer.sendSync("file:saveSync", file, text),
  },
});
