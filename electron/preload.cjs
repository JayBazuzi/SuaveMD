const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("suave", {
  sendDocument: (markdown) => ipcRenderer.send("ai:document", markdown),
  sendInstruction: (instruction) => ipcRenderer.send("ai:instruction", instruction),
  onReplace: (listener) => ipcRenderer.on("ai:replace", (_event, change) => listener(change)),
});
