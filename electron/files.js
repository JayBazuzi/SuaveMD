import { app, dialog, ipcMain } from "electron";
import fs from "node:fs/promises";
import { writeFileSync } from "node:fs";
import path from "node:path";

const filters = [
  { name: "Markdown", extensions: ["md", "markdown"] },
  { name: "All Files", extensions: ["*"] },
];

/** Opens, reads, and saves Markdown files for the renderer, with native file dialogs. */
export function handleFiles(window) {
  // The file named on the command line, opened once, at the first load.
  let startup = (app.isPackaged ? process.argv.slice(1) : process.argv.slice(2)).find((arg) => !arg.startsWith("-"));
  ipcMain.handle("file:startup", () => {
    const file = startup;
    startup = undefined;
    return file && read(path.resolve(file));
  });
  ipcMain.handle("file:open", async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(window, { filters, properties: ["openFile"] });
    return canceled ? undefined : read(filePaths[0]);
  });
  ipcMain.handle("file:read", (_event, file) => read(file));
  ipcMain.handle("file:save", (_event, file, text) => fs.writeFile(file, text));
  ipcMain.handle("file:saveAs", async (_event, name, text) => {
    const { canceled, filePath } = await dialog.showSaveDialog(window, { defaultPath: name, filters });
    if (canceled || !filePath) return undefined;
    await fs.writeFile(filePath, text);
    return { file: filePath, name: path.basename(filePath) };
  });
  // Synchronous, so a pending autosave finishes before the window closes.
  ipcMain.on("file:saveSync", (event, file, text) => {
    try {
      writeFileSync(file, text);
      event.returnValue = true;
    } catch {
      event.returnValue = false;
    }
  });
}

async function read(file) {
  return { file, name: path.basename(file), text: await fs.readFile(file, "utf8") };
}
