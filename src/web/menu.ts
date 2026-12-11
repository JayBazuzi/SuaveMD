import { allCommands, registerCommands, shortcutLabel, type AppCommand } from "./commandRegistry.ts";
import type { AppContext } from "./context.ts";

const menus = ["Format", "Paragraph", "Insert", "Table", "Edit", "View"];

const gestures: [string, string][] = [
  ["Double-tap Ctrl", "Switch between the Markdown and preview panes"],
  ["Click", "Place the cursor"],
  ["Click and drag", "Select text"],
  ["Ctrl+click on a link", "Open the link"],
];

/** Menu bar built from the command registry, plus the keyboard shortcut cheat sheet. */
export function setupMenu(context: AppContext): void {
  const bar = document.getElementById("menubar")!;
  let open: { button: HTMLElement; dropdown: HTMLElement } | undefined;

  function close() {
    open?.dropdown.remove();
    open?.button.classList.remove("open");
    open = undefined;
  }

  function show(name: string, button: HTMLElement) {
    close();
    const dropdown = document.createElement("div");
    dropdown.className = "menu-dropdown";
    for (const command of allCommands().filter((c) => c.group === name)) dropdown.append(menuItem(command));
    const box = button.getBoundingClientRect();
    dropdown.style.left = `${box.left}px`;
    dropdown.style.top = `${box.bottom}px`;
    document.body.append(dropdown);
    button.classList.add("open");
    open = { button, dropdown };
  }

  function menuItem(command: AppCommand): HTMLElement {
    const item = document.createElement("div");
    item.className = "menu-item";
    const label = Object.assign(document.createElement("span"), { textContent: command.label });
    const key = Object.assign(document.createElement("span"), {
      className: "menu-key",
      textContent: command.key ? shortcutLabel(command.key) : "",
    });
    item.append(label, key);
    item.addEventListener("mousedown", (event) => event.preventDefault());
    item.addEventListener("click", () => {
      close();
      command.run(context);
    });
    return item;
  }

  for (const name of menus) {
    const button = Object.assign(document.createElement("button"), { type: "button", textContent: name });
    button.addEventListener("mousedown", (event) => event.preventDefault());
    button.addEventListener("click", () => (open?.button === button ? close() : show(name, button)));
    button.addEventListener("mouseenter", () => {
      if (open && open.button !== button) show(name, button);
    });
    bar.append(button);
  }

  document.addEventListener("mousedown", (event) => {
    if (open && !open.dropdown.contains(event.target as Node) && !bar.contains(event.target as Node)) close();
  });
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      close();
      closeSheet();
    }
  });
  window.addEventListener("blur", close);

  // Cheat sheet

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
    for (const group of menus) {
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

  registerCommands({
    id: "cheatSheet",
    label: "Keyboard shortcuts",
    group: "View",
    key: "Mod-/",
    run: () => (openSheet(), true),
  });
}
