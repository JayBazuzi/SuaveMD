import { basicSetup } from "codemirror";
import { markdown } from "@codemirror/lang-markdown";
import { EditorSelection, Prec } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { toggleBold, toggleItalic, type Command } from "../core/commands.ts";
import { Preview } from "./preview.ts";
import "./style.css";

const sample = `# Welcome to SuaveMD

Type on the left, or click anywhere on the right to put the cursor there.

Press **Ctrl+B** for bold and *Ctrl+I* for italic.

- Lists
- \`inline code\`
- [Links](https://commonmark.org)

> Quotes, too.
`;

const preview = new Preview(document.getElementById("preview")!);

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

function showSelection(view: EditorView) {
  const range = view.state.selection.main;
  preview.showSelection({ from: range.anchor, to: range.head }, view.hasFocus);
}

const view = new EditorView({
  parent: document.getElementById("source")!,
  doc: sample,
  extensions: [
    Prec.highest(
      keymap.of([
        { key: "Mod-b", run: run(toggleBold) },
        { key: "Mod-i", run: run(toggleItalic) },
      ]),
    ),
    basicSetup,
    markdown(),
    EditorView.lineWrapping,
    EditorView.updateListener.of((update) => {
      if (update.docChanged) preview.update(update.state.doc.toString());
      if (update.docChanged || update.selectionSet || update.focusChanged || update.geometryChanged) {
        showSelection(update.view);
      }
    }),
  ],
});

preview.update(view.state.doc.toString());
showSelection(view);
view.focus();

const previewElement = document.getElementById("preview")!;
let dragAnchor: number | undefined;

previewElement.addEventListener("mousedown", (event) => {
  if (event.button !== 0) return;
  event.preventDefault();
  const offset = preview.sourceOffsetAtPoint(event.clientX, event.clientY);
  if (offset === undefined) return;
  dragAnchor = event.shiftKey ? view.state.selection.main.anchor : offset;
  view.dispatch({ selection: EditorSelection.single(dragAnchor, offset), scrollIntoView: true });
  view.focus();
});

window.addEventListener("mousemove", (event) => {
  if (dragAnchor === undefined) return;
  const offset = preview.sourceOffsetAtPoint(event.clientX, event.clientY);
  if (offset !== undefined) {
    view.dispatch({ selection: EditorSelection.single(dragAnchor, offset), scrollIntoView: true });
  }
});

window.addEventListener("mouseup", () => {
  dragAnchor = undefined;
});

previewElement.addEventListener("click", (event) => event.preventDefault());
window.addEventListener("resize", () => showSelection(view));
