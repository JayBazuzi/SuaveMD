import { Transaction } from "@codemirror/state";
import { registerCommands } from "./commandRegistry.ts";
import type { AppContext } from "./context.ts";

/** A file the document saves back to: a path in Electron, or a handle from the browser's File System Access API. */
type FileRef = string | FileSystemFileHandle;

interface OpenedFile {
  file?: FileRef;
  name: string;
  text: string;
}

/** File access in Electron, exposed by the preload script. */
export interface FileBridge {
  open(): Promise<OpenedFile | undefined>;
  /** The file named on the command line, the first time it's asked. */
  startup(): Promise<OpenedFile | undefined>;
  read(path: string): Promise<OpenedFile>;
  save(path: string, text: string): Promise<void>;
  saveAs(name: string, text: string): Promise<{ file: string; name: string } | undefined>;
  saveSync(path: string, text: string): boolean;
}

interface FileHost {
  open(): Promise<OpenedFile | undefined>;
  read(file: FileRef): Promise<string>;
  save(file: FileRef, text: string): Promise<void>;
  /** Without a file to save back to, the browser downloads a copy. */
  saveAs(name: string, text: string): Promise<{ file?: FileRef; name: string } | undefined>;
}

declare global {
  interface Window {
    showOpenFilePicker?(options: object): Promise<FileSystemFileHandle[]>;
    showSaveFilePicker?(options: object): Promise<FileSystemFileHandle>;
  }
}

const storageKey = "suavemd.document";
const autosaveDelay = 1000;
const reloadInterval = 100;
const untitled = "Untitled.md";

interface Stored {
  name: string;
  text: string;
  /** Electron only: the file to reopen. */
  path?: string;
}

/**
 * New, Open, and Save As. Once the document has a file, edits are saved to it a second after typing stops,
 * and changes to the file on disk are loaded within a tenth of a second, asking first if there are unsaved edits.
 * The document is also kept in local storage, so a reload or restart brings it back.
 */
export function setupFiles(context: AppContext): void {
  const { view } = context;
  const electron = window.suave?.files;
  const host = electron ? electronHost(electron) : window.showOpenFilePicker ? pickerHost() : downloadHost();
  const status = Object.assign(document.createElement("span"), { className: "status-text" });
  document.getElementById("statusbar")!.prepend(status);

  let file: FileRef | undefined;
  let name = untitled;
  let savedText: string | undefined = view.state.doc.toString();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let writing = 0;

  const text = () => view.state.doc.toString();
  const dirty = () => text() !== savedText;

  function show() {
    document.title = `${dirty() ? "• " : ""}${name} - SuaveMD`;
  }

  function store() {
    const stored: Stored = { name, text: text(), path: typeof file === "string" ? file : undefined };
    localStorage.setItem(storageKey, JSON.stringify(stored));
  }

  function load(opened: OpenedFile, saved: string | undefined = opened.text) {
    clearTimeout(timer);
    file = opened.file;
    name = opened.name;
    savedText = saved;
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: opened.text },
      selection: { anchor: 0 },
      scrollIntoView: true,
      annotations: Transaction.addToHistory.of(false),
    });
    store();
    show();
  }

  function fail(action: string, error: unknown) {
    if (error instanceof DOMException && error.name === "AbortError") return;
    status.textContent = `Couldn't ${action} ${name}: ${error instanceof Error ? error.message : String(error)}`;
  }

  async function save(): Promise<boolean> {
    clearTimeout(timer);
    if (!file) return saveAs();
    const target = file;
    const saving = text();
    writing++;
    try {
      await host.save(target, saving);
    } catch (error) {
      fail("save", error);
      return false;
    } finally {
      writing--;
    }
    if (file === target) savedText = saving;
    status.textContent = "";
    show();
    return true;
  }

  async function saveAs(): Promise<boolean> {
    const saving = text();
    writing++;
    try {
      const saved = await host.saveAs(name, saving);
      if (!saved) return false;
      file = saved.file;
      name = saved.name;
      savedText = saving;
    } catch (error) {
      fail("save", error);
      return false;
    } finally {
      writing--;
    }
    status.textContent = "";
    store();
    show();
    return true;
  }

  /** Replaces the document with the file's new text from disk, keeping the cursor where it can. */
  function reload(disk: string) {
    clearTimeout(timer);
    savedText = disk;
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: disk },
      selection: { anchor: Math.min(view.state.selection.main.head, disk.length) },
      annotations: Transaction.addToHistory.of(false),
    });
  }

  async function checkDisk() {
    const target = file;
    const expected = savedText;
    if (target && !writing) {
      try {
        const disk = await host.read(target);
        if (file === target && savedText === expected && !writing && disk !== savedText) {
          if (
            !dirty() ||
            confirm(`${name} changed on disk. Reload it and lose your changes, or Cancel to overwrite it?`)
          ) {
            reload(disk);
          } else {
            await save();
          }
        }
      } catch {
        // The file may be missing or mid-write; check again next time.
      }
    }
    setTimeout(() => void checkDisk(), reloadInterval);
  }

  /** Saves or, for a document with no file, asks before its changes are lost. */
  async function canReplace(): Promise<boolean> {
    if (!dirty()) return true;
    if (file) return save();
    return confirm(`Discard the changes to ${name}?`);
  }

  async function open() {
    if (!(await canReplace())) return;
    try {
      const opened = await host.open();
      if (opened) load(opened);
    } catch (error) {
      fail("open", error);
    }
  }

  async function newFile() {
    if (await canReplace()) load({ name: untitled, text: "" });
  }

  registerCommands(
    { id: "newFile", label: "New", group: "File", key: "Mod-n", run: () => (void newFile(), true) },
    { id: "openFile", label: "Open…", group: "File", key: "Mod-o", run: () => (void open(), true) },
    { id: "saveFileAs", label: "Save As…", group: "File", key: "Mod-Shift-s", run: () => (void saveAs(), true) },
  );

  context.onUpdate((update) => {
    if (!update.docChanged) return;
    store();
    show();
    clearTimeout(timer);
    if (file && dirty()) timer = setTimeout(() => void save(), autosaveDelay);
  });

  window.addEventListener("beforeunload", (event) => {
    if (!file || !dirty()) return;
    if (typeof file === "string") electron!.saveSync(file, text());
    else event.preventDefault();
  });

  void checkDisk();
  electron
    ?.startup()
    .then(async (opened) => opened && (await canReplace()) && load(opened))
    .catch((error) => fail("open", error));

  const stored = JSON.parse(localStorage.getItem(storageKey) ?? "null") as Stored | null;
  if (!stored) return show();
  load({ file: stored.path, name: stored.name, text: stored.text }, stored.path ? stored.text : undefined);
  if (stored.path && electron) {
    electron
      .read(stored.path)
      .then((opened) => opened.text !== text() && text() === stored.text && load(opened))
      .catch(() => {
        file = undefined;
        savedText = undefined;
        show();
      });
  }
}

function electronHost(bridge: FileBridge): FileHost {
  return {
    open: () => bridge.open(),
    read: async (file) => (await bridge.read(file as string)).text,
    save: (file, text) => bridge.save(file as string, text),
    saveAs: (name, text) => bridge.saveAs(name, text),
  };
}

const pickerTypes = { types: [{ description: "Markdown", accept: { "text/markdown": [".md", ".markdown"] } }] };

function pickerHost(): FileHost {
  return {
    async open() {
      const [handle] = await window.showOpenFilePicker!(pickerTypes);
      const file = await handle.getFile();
      return { file: handle, name: file.name, text: await file.text() };
    },
    read: async (file) => (await (file as FileSystemFileHandle).getFile()).text(),
    save: (file, text) => writeHandle(file as FileSystemFileHandle, text),
    async saveAs(name, text) {
      const handle = await window.showSaveFilePicker!({ ...pickerTypes, suggestedName: name });
      await writeHandle(handle, text);
      return { file: handle, name: handle.name };
    },
  };
}

async function writeHandle(handle: FileSystemFileHandle, text: string) {
  const writable = await handle.createWritable();
  await writable.write(text);
  await writable.close();
}

/** For browsers without the File System Access API: pick a file to open, and download to save. */
function downloadHost(): FileHost {
  return {
    open: () =>
      new Promise((resolve) => {
        const input = Object.assign(document.createElement("input"), { type: "file", accept: ".md,.markdown" });
        input.addEventListener("change", async () => {
          const file = input.files?.[0];
          resolve(file && { name: file.name, text: await file.text() });
        });
        input.addEventListener("cancel", () => resolve(undefined));
        input.click();
      }),
    read: () => Promise.reject(new Error("no file to read")),
    save: () => Promise.reject(new Error("no file to save to")),
    async saveAs(name, text) {
      const url = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
      Object.assign(document.createElement("a"), { href: url, download: name }).click();
      URL.revokeObjectURL(url);
      return { name };
    },
  };
}
