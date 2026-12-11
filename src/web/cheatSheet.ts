import { allCommands, registerCommands, shortcutLabel } from "./commandRegistry.ts";
import type { AppContext } from "./context.ts";

const groups = ["File", "Format", "Paragraph", "Insert", "Table", "Edit", "View"];

const gestures: [string, string][] = [
  ["Double-tap Ctrl", "Switch between the Markdown and preview panes"],
  ["Click", "Place the cursor"],
  ["Click and drag", "Select text"],
  ["Ctrl+click on a link", "Open the link"],
];

/** The keyboard shortcut cheat sheet (Ctrl+/), built from the command registry. */
export function setupCheatSheet(context: AppContext): void {
  let sheet: HTMLElement | undefined;

  function closeSheet() {
    if (!sheet) return;
    sheet.remove();
    sheet = undefined;
    context.focusPane(context.activePane());
  }

  function openSheet() {
    if (sheet) return closeSheet();
    sheet = document.createElement("div");
    sheet.className = "cheat-sheet";
    const panel = document.createElement("div");
    panel.className = "cheat-panel";
    panel.append(Object.assign(document.createElement("h2"), { textContent: "Keyboard shortcuts" }));
    for (const group of groups) {
      const commands = allCommands().filter((c) => c.group === group && c.key);
      if (!commands.length) continue;
      panel.append(Object.assign(document.createElement("h3"), { textContent: group }));
      for (const command of commands) panel.append(row(command.label, shortcutLabel(command.key!)));
    }
    panel.append(Object.assign(document.createElement("h3"), { textContent: "Gestures" }));
    for (const [gesture, meaning] of gestures) panel.append(row(meaning, gesture));
    sheet.append(panel);
    sheet.addEventListener("mousedown", (event) => {
      if (event.target === sheet) closeSheet();
    });
    document.body.append(sheet);
  }

  function row(label: string, key: string): HTMLElement {
    const element = document.createElement("div");
    element.className = "cheat-row";
    element.append(
      Object.assign(document.createElement("span"), { textContent: label }),
      Object.assign(document.createElement("kbd"), { textContent: key }),
    );
    return element;
  }

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeSheet();
  });

  registerCommands({
    id: "cheatSheet",
    label: "Keyboard shortcuts",
    group: "View",
    key: "Mod-/",
    run: () => (openSheet(), true),
  });
}
