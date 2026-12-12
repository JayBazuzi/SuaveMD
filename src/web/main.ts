import { basicSetup } from "codemirror";
import { insertNewlineContinueMarkup, markdown } from "@codemirror/lang-markdown";
import { redo, selectAll, undo } from "@codemirror/commands";
import { Compartment, EditorSelection, Prec } from "@codemirror/state";
import { EditorView, type ViewUpdate } from "@codemirror/view";
import type { Command } from "../core/commands.ts";
import { isUrl, linkSelection } from "../core/links.ts";
import {
  blockTextRange,
  characterAfter,
  characterBefore,
  documentEnd,
  documentStart,
  moveLeft,
  moveRight,
  moveWordLeft,
  moveWordRight,
  type SourceRange,
  wordAfter,
  wordAt,
  wordBefore,
} from "../core/navigation.ts";
import { keyName, runKey } from "./commandRegistry.ts";
import { setupCommands } from "./commands.ts";
import { setupEditCommands } from "./editCommands.ts";
import { setupTableCommands } from "./tableCommands.ts";
import type { AppContext, Pane } from "./context.ts";
import { onDoubleTapCtrl } from "./doubleTap.ts";
import { Preview } from "./preview.ts";
import { setupAi } from "./ai.ts";
import { setupAutoFormat } from "./autoFormat.ts";
import { setupCheatSheet } from "./cheatSheet.ts";
import { setupLayout } from "./layout.ts";
import { setupOutline } from "./outline.ts";
import { setupStatusBar } from "./statusBar.ts";
import { setupSyncScroll } from "./syncScroll.ts";
import { setupVoice } from "./voice.ts";
import { setupFiles } from "./files.ts";
import { setupRibbon } from "./ribbon.ts";
import "./style.css";
import "./preview-content.css";
import "./chrome.css";
import "./interactions.css";

const sample = `# Welcome to SuaveMD

Type in either pane. Double-tap **Ctrl** to switch panes, or click one. Press **Ctrl+/** for all shortcuts.

## Formatting

- **Ctrl+B** bold, _Ctrl+I_ italic, ~~Ctrl+Shift+X~~ strikethrough
- **Ctrl+1** to **Ctrl+6** headings, **Ctrl+0** plain text
- **Ctrl+K** [links](https://commonmark.org), \`inline code\`

## Lists

1. **Ctrl+Shift+7** numbers, **Ctrl+Shift+8** bullets
2. **Tab** and **Shift+Tab** to indent

- [x] **Ctrl+Shift+9** task lists
- [ ] Click a checkbox to tick it

## Tables

| Key            | Does                      |
| -------------- | ------------------------- |
| **Ctrl+Alt+T** | Insert a table            |
| **Tab**        | Next cell, or add a row   |

> **Ctrl+Shift+.** quotes, too.

> [!TIP]
> GitHub-style alerts work: \`[!NOTE]\`, \`[!TIP]\`, \`[!IMPORTANT]\`, \`[!WARNING]\`, \`[!CAUTION]\`.
`;

const sourcePane = document.getElementById("source-pane")!;
const previewPane = document.getElementById("preview-pane")!;
const previewElement = document.getElementById("preview")!;
const preview = new Preview(previewElement);

let activePane: Pane = "source";
const updateListeners: ((update: ViewUpdate) => void)[] = [];
const paneListeners: ((pane: Pane) => void)[] = [];
const sourceTheme = new Compartment();

function run(command: Command) {
  return (view: EditorView) => {
    const range = view.state.selection.main;
    const edit = command(view.state.doc.toString(), { from: range.from, to: range.to });
    view.dispatch({
      changes: edit.changes,
      selection: EditorSelection.single(edit.selection.from, edit.selection.to),
      scrollIntoView: true,
      userEvent: "input",
    });
    return true;
  };
}

const view = new EditorView({
  parent: document.getElementById("source")!,
  doc: sample,
  extensions: [
    Prec.highest(
      EditorView.domEventHandlers({
        keydown: (event) => {
          if (event.isComposing || !runKey(event, "source", context)) return false;
          event.preventDefault();
          return true;
        },
        paste: (event, view) => {
          const text = event.clipboardData?.getData("text/plain") ?? "";
          if (view.state.selection.main.empty || !isUrl(text)) return false;
          event.preventDefault();
          return run(linkSelection(text))(view);
        },
      }),
    ),
    basicSetup,
    markdown(),
    EditorView.lineWrapping,
    EditorView.contentAttributes.of({ spellcheck: "true" }),
    sourceTheme.of([]),
    EditorView.updateListener.of((update) => {
      if (update.docChanged) preview.update(update.state.doc.toString());
      if (update.focusChanged && update.view.hasFocus) setActivePane("source");
      if (update.docChanged || update.selectionSet || update.focusChanged || update.geometryChanged) {
        showPreviewSelection(update.docChanged || update.selectionSet);
      }
      for (const listener of updateListeners) listener(update);
    }),
  ],
});

function showPreviewSelection(scroll = false) {
  const { anchor, head } = view.state.selection.main;
  preview.showSelection(anchor, head, activePane === "preview", scroll);
}

function setActivePane(pane: Pane) {
  const changed = pane !== activePane;
  activePane = pane;
  sourcePane.classList.toggle("active", pane === "source");
  previewPane.classList.toggle("active", pane === "preview");
  showPreviewSelection();
  if (changed) for (const listener of paneListeners) listener(pane);
}

function focusPane(pane: Pane) {
  if (pane === "source") view.focus();
  else preview.input.focus({ preventScroll: true });
}

preview.input.addEventListener("focus", () => setActivePane("preview"));
onDoubleTapCtrl(() => focusPane(activePane === "source" ? "preview" : "source"));

const context: AppContext = {
  view,
  preview,
  main: document.querySelector("main")!,
  sourcePane,
  previewPane,
  previewElement,
  sourceTheme,
  activePane: () => activePane,
  focusPane,
  onUpdate: (listener) => updateListeners.push(listener),
  onActivePaneChange: (listener) => paneListeners.push(listener),
  runCoreCommand: (command) => run(command)(view),
};

setupTableCommands();
setupCommands();
setupEditCommands(context);
setupRibbon(context);
setupCheatSheet(context);
setupOutline(context);
setupStatusBar(context);
setupLayout(context);
setupAutoFormat(context);
setupSyncScroll(context);
setupAi(context);
setupVoice(context);
setupFiles(context);

preview.update(view.state.doc.toString());
setActivePane("source");
if (new URLSearchParams(location.search).has("test")) Object.assign(window, { __suave: view });
view.focus();

// Mouse in the preview

let dragAnchor: SourceRange | undefined;
const caretAt = (offset: number): SourceRange => ({ from: offset, to: offset });
let dragUnit = caretAt;

const clickUnits: Record<number, (offset: number) => SourceRange> = {
  2: (offset) => wordAt(preview.runs, offset),
  3: (offset) => blockTextRange(preview.runs, offset),
};

previewElement.addEventListener("mousedown", (event) => {
  if (event.button !== 0) return;
  event.preventDefault();
  const target = event.target as Element;
  const link = target.closest<HTMLAnchorElement>("a[href]");
  if (link && (event.ctrlKey || event.metaKey)) {
    window.open(link.href, "_blank", "noopener");
    return;
  }
  const task = target.closest<HTMLElement>("input[data-task]");
  if (task) return toggleTask(Number(task.dataset.task));
  const offset = preview.sourceOffsetAtPoint(event.clientX, event.clientY);
  focusPane("preview");
  if (offset === undefined) return;
  dragUnit = clickUnits[event.detail] ?? caretAt;
  dragAnchor = event.shiftKey ? caretAt(view.state.selection.main.anchor) : dragUnit(offset);
  extendDrag(offset);
});

window.addEventListener("mousemove", (event) => {
  if (dragAnchor === undefined) return;
  const offset = preview.sourceOffsetAtPoint(event.clientX, event.clientY);
  if (offset !== undefined) extendDrag(offset);
});

function extendDrag(offset: number) {
  const anchor = dragAnchor!;
  const unit = dragUnit(offset);
  if (unit.from < anchor.from) select(anchor.to, unit.from);
  else select(anchor.from, unit.to);
}

function toggleTask(offset: number) {
  const mark = view.state.sliceDoc(offset, offset + 1);
  view.dispatch({ changes: { from: offset, to: offset + 1, insert: mark === " " ? "x" : " " }, userEvent: "input" });
}

window.addEventListener("mouseup", () => {
  dragAnchor = undefined;
});

previewElement.addEventListener("click", (event) => event.preventDefault());
window.addEventListener("resize", () => showPreviewSelection());

// Keyboard in the preview

let goalX: number | undefined;

function select(anchor: number, head: number) {
  view.dispatch({ selection: EditorSelection.single(anchor, head), scrollIntoView: true });
}

function moveTo(head: number, extend: boolean) {
  select(extend ? view.state.selection.main.anchor : head, head);
}

function replace(from: number, to: number, insert: string) {
  view.dispatch({
    changes: { from, to, insert },
    selection: EditorSelection.cursor(from + insert.length),
    scrollIntoView: true,
    userEvent: insert ? "input.type" : "delete",
  });
}

function insertText(text: string) {
  const { from, to } = view.state.selection.main;
  replace(from, to, text);
}

function deleteCharacter(find: typeof characterBefore) {
  const { from, to, empty } = view.state.selection.main;
  if (!empty) return replace(from, to, "");
  const range = find(preview.runs, from);
  if (range) replace(range.from, range.to, "");
}

function deleteWord(find: typeof wordBefore) {
  const { from, to, empty } = view.state.selection.main;
  if (!empty) return replace(from, to, "");
  const ranges = find(preview.runs, from);
  if (ranges.length === 0) return;
  view.dispatch({
    changes: ranges.map((range) => ({ ...range, insert: "" })),
    selection: EditorSelection.cursor(Math.min(from, ranges[0].from)),
    scrollIntoView: true,
    userEvent: "delete",
  });
}

function verticalTarget(head: number, direction: 1 | -1): number {
  const start = preview.caretRectAt(head);
  if (!start) return head;
  goalX ??= start.left;
  const viewport = preview.viewportRect;
  const content = preview.contentRect;
  for (
    let y = direction > 0 ? start.bottom + 2 : start.top - 2;
    y > content.top && y < content.bottom;
    y += 4 * direction
  ) {
    if (y < viewport.top || y > viewport.bottom) {
      const shift = y < viewport.top ? y - viewport.top - 20 : y - viewport.bottom + 20;
      preview.scrollBy(shift);
      y -= shift;
    }
    const offset = preview.sourceOffsetAtPoint(goalX, y);
    if (offset === undefined) continue;
    const rect = preview.caretRectAt(offset);
    if (rect && (direction > 0 ? rect.top >= start.bottom - 1 : rect.bottom <= start.top + 1)) return offset;
  }
  return direction > 0 ? documentEnd(preview.runs) : documentStart(preview.runs);
}

function lineEdgeTarget(head: number, edge: "start" | "end"): number {
  const rect = preview.caretRectAt(head);
  if (!rect) return head;
  const content = preview.contentRect;
  const x = edge === "start" ? content.left + 1 : content.right - 1;
  return preview.sourceOffsetAtPoint(x, rect.top + rect.height / 2) ?? head;
}

preview.input.addEventListener("keydown", (event) => {
  if (event.isComposing) return;
  const { head, from, to, empty } = view.state.selection.main;
  const extend = event.shiftKey;
  const name = keyName(event);
  let handled = true;
  if (!["ArrowUp", "ArrowDown"].includes(event.key)) goalX = undefined;

  if (runKey(event, "preview", context)) handled = true;
  else if (name.replace("Shift-", "") === "Mod-ArrowLeft") moveTo(moveWordLeft(preview.runs, head), extend);
  else if (name.replace("Shift-", "") === "Mod-ArrowRight") moveTo(moveWordRight(preview.runs, head), extend);
  else if (name === "Mod-Backspace") deleteWord(wordBefore);
  else if (name === "Mod-Delete") deleteWord(wordAfter);
  else if (event.key === "ArrowLeft") moveTo(!extend && !empty ? from : moveLeft(preview.runs, head), extend);
  else if (event.key === "ArrowRight") moveTo(!extend && !empty ? to : moveRight(preview.runs, head), extend);
  else if (event.key === "ArrowUp") moveTo(verticalTarget(head, -1), extend);
  else if (event.key === "ArrowDown") moveTo(verticalTarget(head, 1), extend);
  else if (name.replace("Shift-", "") === "Mod-Home") moveTo(documentStart(preview.runs), extend);
  else if (name.replace("Shift-", "") === "Mod-End") moveTo(documentEnd(preview.runs), extend);
  else if (event.key === "Home") moveTo(lineEdgeTarget(head, "start"), extend);
  else if (event.key === "End") moveTo(lineEdgeTarget(head, "end"), extend);
  else if (event.key === "Backspace") deleteCharacter(characterBefore);
  else if (event.key === "Delete") deleteCharacter(characterAfter);
  else if (event.key === "Enter") insertNewlineContinueMarkup(view);
  else if (name === "Mod-a") selectAll(view);
  else if (name === "Mod-z") undo(view);
  else if (name === "Mod-y" || name === "Mod-Shift-z") redo(view);
  else if (name === "Mod-c" || name === "Mod-x") {
    if (!empty) {
      void navigator.clipboard.writeText(view.state.sliceDoc(from, to));
      if (name === "Mod-x") replace(from, to, "");
    }
  } else if (event.key === "Tab") handled = true;
  else handled = false;

  if (handled) event.preventDefault();
});

preview.input.addEventListener("input", (event) => {
  if ((event as InputEvent).isComposing) return;
  if (preview.input.value) insertText(preview.input.value);
  preview.input.value = "";
});

preview.input.addEventListener("compositionend", (event) => {
  if (event.data) insertText(event.data);
  preview.input.value = "";
});

preview.input.addEventListener("paste", (event) => {
  event.preventDefault();
  const text = event.clipboardData?.getData("text/plain");
  if (text && isUrl(text)) run(linkSelection(text))(view);
  else if (text) insertText(text);
});

for (const type of ["copy", "cut"] as const) {
  preview.input.addEventListener(type, (event) => {
    const { from, to, empty } = view.state.selection.main;
    event.preventDefault();
    if (empty) return;
    event.clipboardData?.setData("text/plain", view.state.sliceDoc(from, to));
    if (type === "cut") replace(from, to, "");
  });
}
