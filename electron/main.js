import { app, BrowserWindow, Menu, shell } from "electron";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

function createWindow() {
  const window = new BrowserWindow({ width: 1400, height: 900, title: "SuaveMD" });
  window.removeMenu();
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^(https?|mailto):/i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event) => event.preventDefault());
  window.webContents.on("context-menu", (_event, params) => showContextMenu(window, params));
  window.loadFile(path.join(root, "dist", "index.html"));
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

app.whenReady().then(createWindow);
app.on("window-all-closed", () => app.quit());
