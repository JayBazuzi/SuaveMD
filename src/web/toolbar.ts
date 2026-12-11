import { activeFormats } from "../core/activeFormats.ts";
import { findCommand, shortcutLabel } from "./commandRegistry.ts";
import type { AppContext } from "./context.ts";

type Item = { id: string; text: string; style?: string } | "separator";

const items: Item[] = [
  { id: "bold", text: "B", style: "font-weight: 700" },
  { id: "italic", text: "I", style: "font-style: italic" },
  { id: "strikethrough", text: "S", style: "text-decoration: line-through" },
  { id: "link", text: "Link" },
  "separator",
  { id: "paragraph", text: "\u00b6" },
  { id: "heading1", text: "H1" },
  { id: "heading2", text: "H2" },
  { id: "heading3", text: "H3" },
  "separator",
  { id: "bulletList", text: "\u2022 List" },
  { id: "numberedList", text: "1. List" },
  { id: "taskList", text: "\u2611 Tasks" },
  { id: "indent", text: "\u2192" },
  { id: "outdent", text: "\u2190" },
  "separator",
  { id: "blockquote", text: "\u201c Quote" },
  { id: "codeBlock", text: "</> Code" },
  { id: "horizontalRule", text: "\u2014" },
  { id: "table", text: "Table" },
];

/** Toolbar with formatting buttons that show which formats are on at the cursor. */
export function setupToolbar(context: AppContext): void {
  const toolbar = document.getElementById("toolbar")!;
  const buttons = new Map<string, HTMLButtonElement>();
  for (const item of items) {
    if (item === "separator") {
      toolbar.append(Object.assign(document.createElement("span"), { className: "separator" }));
      continue;
    }
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = item.text;
    if (item.style) button.style.cssText = item.style;
    button.addEventListener("mousedown", (event) => event.preventDefault());
    button.addEventListener("click", () => findCommand(item.id)?.run(context));
    buttons.set(item.id, button);
    toolbar.append(button);
  }

  let pending = false;
  function refresh() {
    pending = false;
    const { head } = context.view.state.selection.main;
    const formats = activeFormats(context.view.state.doc.toString(), head);
    for (const [id, button] of buttons) {
      const command = findCommand(id);
      button.disabled = !command;
      button.classList.toggle("on", formats.has(id));
      button.title = command ? command.label + (command.key ? ` (${shortcutLabel(command.key)})` : "") : id;
    }
  }
  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(refresh);
  }

  context.onUpdate((update) => {
    if (update.docChanged || update.selectionSet) schedule();
  });
  refresh();
}
