import { EditorView } from "@codemirror/view";
import { currentHeading, headings, type Heading } from "../core/outline.ts";
import { registerCommands } from "./commandRegistry.ts";
import type { AppContext } from "./context.ts";

const storageKey = "suavemd.outline";

/** Outline panel listing headings; click to jump. */
export function setupOutline(context: AppContext): void {
  const panel = document.getElementById("outline")!;
  const title = Object.assign(document.createElement("div"), { className: "outline-title", textContent: "Outline" });
  const list = Object.assign(document.createElement("div"), { className: "outline-list" });
  panel.append(title, list);

  let found: Heading[] = [];
  let pending = false;
  let docChanged = true;

  function refresh() {
    pending = false;
    if (panel.hidden) return;
    if (docChanged) {
      found = headings(context.view.state.doc.toString());
      list.replaceChildren(...found.map(item));
      if (!found.length) {
        list.append(
          Object.assign(document.createElement("div"), { className: "outline-empty", textContent: "No headings" }),
        );
      }
      docChanged = false;
    }
    const current = currentHeading(found, context.view.state.selection.main.head);
    [...list.querySelectorAll(".outline-item")].forEach((element, index) =>
      element.classList.toggle("current", index === current),
    );
  }

  function item(heading: Heading): HTMLElement {
    const element = document.createElement("div");
    element.className = "outline-item";
    element.textContent = heading.text || "(empty)";
    element.style.paddingLeft = `${0.6 + (heading.depth - 1) * 0.9}em`;
    element.title = heading.text;
    element.addEventListener("mousedown", (event) => event.preventDefault());
    element.addEventListener("click", () => {
      context.view.dispatch({
        selection: { anchor: heading.offset },
        effects: EditorView.scrollIntoView(heading.offset, { y: "start", yMargin: 8 }),
      });
      context.focusPane(context.activePane());
    });
    return element;
  }

  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(refresh);
  }

  function setVisible(visible: boolean) {
    panel.hidden = !visible;
    localStorage.setItem(storageKey, String(visible));
    docChanged = true;
    refresh();
    context.view.requestMeasure();
    window.dispatchEvent(new Event("resize"));
  }

  context.onUpdate((update) => {
    if (update.docChanged) docChanged = true;
    if (update.docChanged || update.selectionSet) schedule();
  });

  registerCommands({
    id: "toggleOutline",
    label: "Outline",
    group: "View",
    key: "Mod-Shift-o",
    run: () => {
      setVisible(Boolean(panel.hidden));
      return true;
    },
  });

  setVisible(localStorage.getItem(storageKey) === "true");
}
