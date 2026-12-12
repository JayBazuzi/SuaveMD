import { app, BrowserWindow, Menu, net, protocol, shell } from "electron";
import electronUpdater from "electron-updater";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { startAiBridge } from "./aiBridge.js";
import { handleFiles } from "./files.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// Serve the web build from app:// rather than file://, so it can fetch its own files (the speech model's wasm).
protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

function serveApp() {
  protocol.handle("app", (request) =>
    net.fetch(pathToFileURL(path.join(root, "dist", decodeURIComponent(new URL(request.url).pathname))).toString()),
  );
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1400,
    height: 900,
    title: "SuaveMD",
    webPreferences: { preload: path.join(root, "electron", "preload.cjs") },
  });
  window.removeMenu();
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^(https?|mailto):/i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event) => event.preventDefault());
  window.webContents.on("context-menu", (_event, params) => showContextMenu(window, params));
  window.loadURL(`app://suavemd/index.html${process.env.SUAVEMD_TEST ? "?test" : ""}`);
  startAiBridge(window);
  handleFiles(window);
  return window;
}

function showContextMenu(window, params) {
  const suggestions = params.dictionarySuggestions.map((word) => ({
    label: word,
    click: () => window.webContents.replaceMisspelling(word),
  }));
  const spelling = params.misspelledWord
    ? [
        ...suggestions,
        {
          label: "Add to dictionary",
          click: () => window.webContents.session.addWordToSpellCheckerDictionary(params.misspelledWord),
        },
        { type: "separator" },
      ]
    : [];
  Menu.buildFromTemplate([...spelling, { role: "cut" }, { role: "copy" }, { role: "paste" }]).popup({ window });
}

const updateCheckInterval = 4 * 60 * 60 * 1000;

function checkForUpdates(window) {
  const { autoUpdater } = electronUpdater;
  autoUpdater.on("update-downloaded", (info) => window.webContents.send("update:ready", info.version));
  autoUpdater.checkForUpdates().catch(() => {});
  setInterval(() => autoUpdater.checkForUpdates().catch(() => {}), updateCheckInterval);
}

app.whenReady().then(() => {
  serveApp();
  checkForUpdates(createWindow());
});
app.on("window-all-closed", () => app.quit());
