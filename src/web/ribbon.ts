import { activeFormats } from "../core/activeFormats.ts";
import { insertTable } from "../core/tables.ts";
import { findCommand, shortcutLabel } from "./commandRegistry.ts";
import type { AppContext } from "./context.ts";
import { icon, type IconName } from "./icons.ts";
import { isDictating } from "./voice.ts";

interface ButtonSpec {
  /** The command the button runs, and whose label and key make the tooltip. */
  id: string;
  icon: IconName | { glyph: string };
  text?: string;
  large?: boolean;
  tip?: string;
  isOn?: () => boolean;
  isEnabled?: () => boolean;
  run?: () => void;
  /** Opens a dropdown under the button instead of running a command. */
  dropdown?: (button: HTMLButtonElement) => void;
}

const styles = [
  { id: "paragraph", name: "Normal" },
  { id: "heading1", name: "Heading 1" },
  { id: "heading2", name: "Heading 2" },
  { id: "heading3", name: "Heading 3" },
  { id: "heading4", name: "Heading 4" },
  { id: "blockquote", name: "Quote" },
  { id: "codeBlock", name: "Code" },
];

const collapsedKey = "suavemd.ribbonCollapsed";
const pickerSize = 8;

/** Word-style ribbon: tabs of grouped command buttons that show which formats are on at the cursor. */
export function setupRibbon(context: AppContext): void {
  const ribbon = document.getElementById("ribbon")!;
  const root = document.documentElement;
  const outline = document.getElementById("outline")!;
  const tabStrip = div("ribbon-tabs");
  const panel = div("ribbon-panel");
  ribbon.append(tabStrip, panel);
  ribbon.addEventListener("mousedown", (event) => event.preventDefault());

  let formats = new Set<string>();
  const buttons: { spec: ButtonSpec; element: HTMLButtonElement }[] = [];
  const tiles = new Map<string, HTMLButtonElement>();
  let dropdown: HTMLElement | undefined;

  const run = (id: string) => findCommand(id)?.run(context);
  const isSideBySide = () => context.main.dataset.layout !== "thumb";
  const inList = () => formats.has("bulletList") || formats.has("numberedList");

  function button(spec: ButtonSpec): HTMLButtonElement {
    const element = document.createElement("button");
    element.type = "button";
    element.className = spec.large ? "ribbon-button large" : "ribbon-button";
    element.dataset.command = spec.id;
    element.innerHTML =
      typeof spec.icon === "string" ? icon(spec.icon) : `<span class="glyph">${spec.icon.glyph}</span>`;
    if (spec.text) element.append(span("ribbon-button-text", spec.text));
    element.addEventListener("click", () => {
      const wasOpen = element.classList.contains("open");
      closeDropdown();
      if (spec.dropdown) {
        if (!wasOpen) spec.dropdown(element);
      } else {
        closePeek();
        if (spec.run) spec.run();
        else run(spec.id);
      }
      schedule();
    });
    buttons.push({ spec, element });
    return element;
  }

  const small = (id: string, name: ButtonSpec["icon"], text?: string, extra: Partial<ButtonSpec> = {}) =>
    button({ id, icon: name, text, ...extra });
  const large = (id: string, name: IconName, text: string, extra: Partial<ButtonSpec> = {}) =>
    button({ id, icon: name, text, large: true, ...extra });

  function group(label: string, ...children: HTMLElement[]): HTMLElement {
    const element = div("ribbon-group");
    const body = div("ribbon-group-body");
    body.append(...children);
    element.append(body, span("ribbon-group-label", label));
    return element;
  }

  function stack(...children: HTMLElement[]): HTMLElement {
    const element = div("ribbon-stack");
    element.append(...children);
    return element;
  }

  function row(...children: HTMLElement[]): HTMLElement {
    const element = div("ribbon-row");
    element.append(...children);
    return element;
  }

  // Styles gallery

  function currentStyle(): string {
    const level = [1, 2, 3, 4, 5, 6].find((n) => formats.has(`heading${n}`));
    if (level) return `heading${level}`;
    if (formats.has("codeBlock")) return "codeBlock";
    if (formats.has("blockquote")) return "blockquote";
    return "paragraph";
  }

  function applyStyle(id: string) {
    const current = currentStyle();
    if (id === current) return;
    if (current === "blockquote" || current === "codeBlock") {
      run(current);
      if (id !== "paragraph") run(id);
    } else run(id);
  }

  function gallery(): HTMLElement {
    const element = div("style-gallery");
    for (const style of styles) {
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = "style-tile";
      tile.dataset.style = style.id;
      tile.append(span("style-sample", "AaBbCc"), span("style-name", style.name));
      tile.addEventListener("click", () => {
        closePeek();
        applyStyle(style.id);
        schedule();
      });
      tiles.set(style.id, tile);
      element.append(tile);
    }
    return element;
  }

  // Table grid picker

  function openTablePicker(anchor: HTMLElement) {
    const picker = div("table-picker");
    const caption = div("table-picker-caption");
    caption.textContent = "Insert Table";
    const grid = div("table-picker-grid");
    const cells: HTMLElement[] = [];
    for (let rowIndex = 1; rowIndex <= pickerSize; rowIndex++) {
      for (let column = 1; column <= pickerSize; column++) {
        const cell = div("table-picker-cell");
        cell.addEventListener("mouseenter", () => {
          caption.textContent = `${column} x ${rowIndex} Table`;
          cells.forEach((other, index) =>
            other.classList.toggle("hot", index % pickerSize < column && Math.floor(index / pickerSize) < rowIndex),
          );
        });
        cell.addEventListener("click", () => {
          closeDropdown();
          closePeek();
          context.runCoreCommand(insertTable(rowIndex, column));
        });
        cells.push(cell);
      }
    }
    grid.append(...cells);
    picker.append(caption, grid);
    picker.addEventListener("mousedown", (event) => event.preventDefault());
    const box = anchor.getBoundingClientRect();
    picker.style.left = `${box.left}px`;
    picker.style.top = `${box.bottom + 2}px`;
    document.body.append(picker);
    anchor.classList.add("open");
    dropdown = picker;
  }

  function closeDropdown() {
    dropdown?.remove();
    dropdown = undefined;
    ribbon.querySelector(".open")?.classList.remove("open");
  }

  function closePeek() {
    ribbon.classList.remove("peek");
  }

  function closeAll() {
    closeDropdown();
    closePeek();
  }

  document.addEventListener("mousedown", (event) => {
    const target = event.target as Node;
    if (!ribbon.contains(target) && !dropdown?.contains(target)) closeAll();
  });
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeAll();
  });
  window.addEventListener("blur", closeAll);

  // Tabs

  const tabs: Record<string, HTMLElement[]> = {
    File: [
      group(
        "File",
        large("newFile", "newFile", "New"),
        large("openFile", "openFile", "Open"),
        large("saveFile", "saveFile", "Save"),
        large("saveFileAs", "saveFileAs", "Save As"),
      ),
    ],
    Home: [
      group(
        "Font",
        row(small("bold", { glyph: "B" }), small("italic", { glyph: "I" }), small("strikethrough", { glyph: "S" })),
      ),
      group(
        "Paragraph",
        stack(
          row(
            small("bulletList", "bulletList"),
            small("numberedList", "numberedList"),
            small("taskList", "taskList"),
            small("outdent", "outdent", undefined, { tip: "Decrease indent", isEnabled: inList }),
            small("indent", "indent", undefined, { tip: "Increase indent", isEnabled: inList }),
          ),
          row(small("blockquote", "blockquote"), small("codeBlock", "codeBlock")),
        ),
      ),
      group("Styles", gallery()),
      group("Editing", stack(small("find", "find", "Find"), small("replace", "replace", "Replace"))),
    ],
    Insert: [
      group(
        "Tables",
        large("table", "table", "Table", {
          tip: "Insert table",
          isOn: () => false,
          dropdown: openTablePicker,
        }),
      ),
      group("Links", large("link", "link", "Link", { isOn: () => false })),
      group("Text", large("horizontalRule", "horizontalRule", "Horizontal Line")),
      group("Voice", large("dictate", "microphone", "Dictate", { isOn: isDictating })),
    ],
    Table: [
      group(
        "Rows & Columns",
        large("tableAddRow", "tableAddRow", "Insert Below", { tip: "Insert row below" }),
        large("tableAddColumn", "tableAddColumn", "Insert Right", { tip: "Insert column right" }),
      ),
      group(
        "Delete",
        stack(
          small("tableDeleteRow", "tableDeleteRow", "Delete Row"),
          small("tableDeleteColumn", "tableDeleteColumn", "Delete Column"),
        ),
      ),
    ],
    View: [
      group(
        "Views",
        large("toggleLayout", "sideBySide", "Side by Side", {
          tip: "Side by side view",
          isOn: isSideBySide,
          run: () => !isSideBySide() && run("toggleLayout"),
        }),
        large("toggleLayout", "thumbnail", "Thumbnail", {
          tip: "Thumbnail view",
          isOn: () => !isSideBySide(),
          run: () => isSideBySide() && run("toggleLayout"),
        }),
      ),
      group(
        "Show",
        stack(
          small("toggleOutline", "outline", "Outline", {
            tip: "Outline (navigation pane)",
            isOn: () => !outline.hidden,
          }),
          small("swapPanes", "swapPanes", "Swap Panes"),
        ),
      ),
      group(
        "Appearance",
        stack(
          small("toggleTheme", "darkTheme", "Dark Theme", { isOn: () => root.dataset.theme === "dark" }),
          small("readingWidth", "readingWidth", "Reading Width"),
        ),
      ),
      group(
        "Zoom",
        large("zoomReset", "zoomReset", "100%"),
        stack(small("zoomIn", "zoomIn", "Zoom In"), small("zoomOut", "zoomOut", "Zoom Out")),
      ),
      group("Help", large("cheatSheet", "keyboard", "Keyboard Shortcuts")),
    ],
  };

  const tabButtons = new Map<string, HTMLButtonElement>();
  let selected = "Home";

  function select(name: string) {
    selected = name;
    for (const [tabName, tab] of tabButtons) tab.classList.toggle("selected", tabName === name);
    panel.replaceChildren(...tabs[name], collapseButton);
  }

  let collapsed = localStorage.getItem(collapsedKey) === "true";
  function setCollapsed(value: boolean) {
    collapsed = value;
    localStorage.setItem(collapsedKey, String(value));
    closeAll();
    ribbon.classList.toggle("collapsed", value);
    collapseButton.title = value ? "Pin the ribbon (double-click a tab)" : "Collapse the ribbon (double-click a tab)";
    context.view.requestMeasure();
    window.dispatchEvent(new Event("resize"));
  }

  const collapseButton = document.createElement("button");
  collapseButton.type = "button";
  collapseButton.className = "ribbon-collapse";
  collapseButton.innerHTML = icon("collapse");
  collapseButton.addEventListener("click", () => setCollapsed(!collapsed));

  for (const name of Object.keys(tabs)) {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = name === "Table" ? "ribbon-tab contextual" : "ribbon-tab";
    tab.textContent = name;
    tab.addEventListener("click", () => {
      const peeking = ribbon.classList.contains("peek") && selected === name;
      closeAll();
      select(name);
      if (collapsed && !peeking) ribbon.classList.add("peek");
    });
    tab.addEventListener("dblclick", () => setCollapsed(!collapsed));
    tabButtons.set(name, tab);
    tabStrip.append(tab);
  }

  // State

  let pending = false;
  function refresh() {
    pending = false;
    formats = activeFormats(context.view.state.doc.toString(), context.view.state.selection.main.head);
    const inTable = formats.has("table");
    tabButtons.get("Table")!.hidden = !inTable;
    if (!inTable && selected === "Table") select("Home");
    for (const { spec, element } of buttons) {
      const command = findCommand(spec.id);
      element.disabled = !command || (spec.isEnabled ? !spec.isEnabled() : false);
      element.classList.toggle("on", spec.isOn ? spec.isOn() : formats.has(spec.id));
      element.title = tooltip(spec.tip ?? command?.label ?? spec.id, command?.key);
    }
    const style = currentStyle();
    for (const [id, tile] of tiles) {
      tile.classList.toggle("current", id === style);
      tile.title = tooltip(styles.find((s) => s.id === id)!.name, findCommand(id)?.key);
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
  const observer = new MutationObserver(schedule);
  observer.observe(context.main, { attributes: true, attributeFilter: ["data-layout"] });
  observer.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  observer.observe(outline, { attributes: true, attributeFilter: ["hidden"] });

  select("Home");
  setCollapsed(collapsed);
  schedule();
}

function tooltip(label: string, key: string | undefined): string {
  return key ? `${label} (${shortcutLabel(key)})` : label;
}

function div(className: string): HTMLDivElement {
  return Object.assign(document.createElement("div"), { className });
}

function span(className: string, text: string): HTMLSpanElement {
  return Object.assign(document.createElement("span"), { className, textContent: text });
}
