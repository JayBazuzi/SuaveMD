import { basicSetup } from "codemirror";
import { insertNewlineContinueMarkup, markdown } from "@codemirror/lang-markdown";
import { redo, selectAll, undo } from "@codemirror/commands";
import { EditorSelection, Prec } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import {
  setHeading,
  toggleBold,
  toggleBulletList,
  toggleItalic,
  toggleNumberedList,
  type Command,
} from "../core/commands.ts";
import {
  characterAfter,
  characterBefore,
  documentEnd,
  documentStart,
  moveLeft,
  moveRight,
} from "../core/navigation.ts";
import { onDoubleTapCtrl } from "./doubleTap.ts";
import { Preview } from "./preview.ts";
import "./style.css";

const sample = `# Welcome to SuaveMD

Type in either pane. Double-tap **Ctrl** to switch panes, or click one.

## Formatting

- **Ctrl+B** bold, *Ctrl+I* italic
- **Ctrl+1** to **Ctrl+6** headings, **Ctrl+0** plain text
- **Ctrl+Shift+8** bullets, **Ctrl+Shift+7** numbers

1. Numbered
2. \`inline code\`
3. [Links](https://commonmark.org)

> Quotes, too.
`;

const formatting: { key: string; command: Command }[] = [
  { key: "Mod-b", command: toggleBold },
  { key: "Mod-i", command: toggleItalic },
  ...[0, 1, 2, 3, 4, 5, 6].map((level) => ({ key: `Mod-${level}`, command: setHeading(level) })),
  { key: "Mod-Shift-8", command: toggleBulletList },
  { key: "Mod-Shift-7", command: toggleNumberedList },
];

const sourcePane = document.getElementById("source-pane")!;
const previewPane = document.getElementById("preview-pane")!;
const previewElement = document.getElementById("preview")!;
const preview = new Preview(previewElement);

type Pane = "source" | "preview";
let activePane: Pane = "source";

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
    Prec.highest(keymap.of(formatting.map(({ key, command }) => ({ key, run: run(command) })))),
    basicSetup,
    markdown(),
    EditorView.lineWrapping,
    EditorView.updateListener.of((update) => {
      if (update.docChanged) preview.update(update.state.doc.toString());
      if (update.focusChanged && update.view.hasFocus) setActivePane("source");
      if (update.docChanged || update.selectionSet || update.focusChanged || update.geometryChanged) {
        showPreviewSelection();
      }
    }),
  ],
});

function showPreviewSelection() {
  const { anchor, head } = view.state.selection.main;
  preview.showSelection(anchor, head, activePane === "preview");
}

function setActivePane(pane: Pane) {
  activePane = pane;
  sourcePane.classList.toggle("active", pane === "source");
  previewPane.classList.toggle("active", pane === "preview");
  showPreviewSelection();
}

function focusPane(pane: Pane) {
  if (pane === "source") view.focus();
  else preview.input.focus({ preventScroll: true });
}

preview.input.addEventListener("focus", () => setActivePane("preview"));
onDoubleTapCtrl(() => focusPane(activePane === "source" ? "preview" : "source"));

preview.update(view.state.doc.toString());
setActivePane("source");
view.focus();

// Mouse in the preview

let dragAnchor: number | undefined;

previewElement.addEventListener("mousedown", (event) => {
  if (event.button !== 0) return;
  event.preventDefault();
  const offset = preview.sourceOffsetAtPoint(event.clientX, event.clientY);
  focusPane("preview");
  if (offset === undefined) return;
  dragAnchor = event.shiftKey ? view.state.selection.main.anchor : offset;
  select(dragAnchor, offset);
});

window.addEventListener("mousemove", (event) => {
  if (dragAnchor === undefined) return;
  const offset = preview.sourceOffsetAtPoint(event.clientX, event.clientY);
  if (offset !== undefined) select(dragAnchor, offset);
});

window.addEventListener("mouseup", () => {
  dragAnchor = undefined;
});

previewElement.addEventListener("click", (event) => event.preventDefault());
window.addEventListener("resize", showPreviewSelection);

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

function keyName(event: KeyboardEvent): string {
  const key = event.code.startsWith("Digit")
    ? event.code.slice(5)
    : event.key.length === 1
      ? event.key.toLowerCase()
      : event.key;
  return [
    event.ctrlKey || event.metaKey ? "Mod-" : "",
    event.altKey ? "Alt-" : "",
    event.shiftKey ? "Shift-" : "",
    key,
  ].join("");
}

preview.input.addEventListener("keydown", (event) => {
  if (event.isComposing) return;
  const { head, from, to, empty } = view.state.selection.main;
  const extend = event.shiftKey;
  const name = keyName(event);
  const formattingCommand = formatting.find(({ key }) => key === name)?.command;
  let handled = true;
  if (!["ArrowUp", "ArrowDown"].includes(event.key)) goalX = undefined;

  if (formattingCommand) run(formattingCommand)(view);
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
  if (text) insertText(text);
});
