import { textStats } from "../core/textStats.ts";
import type { AppContext } from "./context.ts";

/** Status bar with word and character counts, the active pane, and the layout. */
export function setupStatusBar(context: AppContext): void {
  const bar = document.getElementById("statusbar")!;
  let pending = false;

  function refresh() {
    pending = false;
    const { from, to } = context.view.state.selection.main;
    const runs = context.preview.runs;
    const all = textStats(runs);
    const parts = [`${all.words} words`, `${all.characters} characters`];
    if (from !== to) {
      const selected = textStats(runs, from, to);
      parts.push(`Selected: ${selected.words} words, ${selected.characters} characters`);
    }
    const layout = context.main.dataset.layout === "thumb" ? "Thumbnail" : "Side by side";
    const pane = context.activePane() === "source" ? "Markdown" : "Preview";
    bar.replaceChildren(...[parts.join(" \u00b7 "), `${pane} focused \u00b7 ${layout}`].map(span));
  }
  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(refresh);
  }

  context.onUpdate((update) => {
    if (update.docChanged || update.selectionSet) schedule();
  });
  context.onActivePaneChange(schedule);
  new MutationObserver(schedule).observe(context.main, { attributes: true, attributeFilter: ["data-layout"] });
  refresh();
}

function span(text: string): HTMLElement {
  return Object.assign(document.createElement("span"), { textContent: text });
}
