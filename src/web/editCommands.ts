import { getSearchQuery, openSearchPanel, searchPanelOpen } from "@codemirror/search";
import type { EditorState } from "@codemirror/state";
import type { SourceRange } from "../core/navigation.ts";
import { registerCommands } from "./commandRegistry.ts";
import type { AppContext } from "./context.ts";

const maxHighlightedMatches = 1000;

/** Registers find and replace, and highlights the search matches in the preview. */
export function setupEditCommands(context: AppContext): void {
  registerCommands(
    {
      id: "find",
      label: "Find",
      group: "Edit",
      key: "Mod-f",
      run: (c) => {
        c.focusPane("source");
        return openSearchPanel(c.view);
      },
    },
    {
      id: "replace",
      label: "Replace",
      group: "Edit",
      key: "Mod-h",
      run: (c) => {
        c.focusPane("source");
        openSearchPanel(c.view);
        c.view.dom.querySelector<HTMLInputElement>(".cm-search input[name=replace]")?.select();
        return true;
      },
    },
  );

  const highlightMatches = () => context.preview.showSearchMatches(searchMatches(context.view.state));
  context.onUpdate(highlightMatches);
  window.addEventListener("resize", highlightMatches);
}

function searchMatches(state: EditorState): SourceRange[] {
  const query = getSearchQuery(state);
  if (!searchPanelOpen(state) || !query.valid) return [];
  const matches: SourceRange[] = [];
  const cursor = query.getCursor(state);
  for (let match = cursor.next(); !match.done && matches.length < maxHighlightedMatches; match = cursor.next()) {
    matches.push(match.value);
  }
  return matches;
}
