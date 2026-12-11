import type { AppContext, Pane } from "./context.ts";

export interface AppCommand {
  /** Stable id, used by the toolbar and menus. */
  id: string;
  /** Shown in menus, tooltips, and the shortcut cheat sheet. */
  label: string;
  /** Menu group, e.g. "Format", "Paragraph", "Insert", "Table", "Edit", "View". */
  group: string;
  /** CodeMirror-style key name, e.g. "Mod-b", "Mod-Shift-8", "Tab", "Mod-\\". See keyName(). */
  key?: string;
  /** Limit the key binding to one pane; the command can still run from menus and toolbar. */
  pane?: Pane;
  /** Returns false when the command doesn't apply here, letting the key fall through to the next command or default. */
  run(context: AppContext): boolean;
}

const commands: AppCommand[] = [];

export function registerCommands(...newCommands: AppCommand[]): void {
  commands.push(...newCommands);
}

export function allCommands(): readonly AppCommand[] {
  return commands;
}

export function findCommand(id: string): AppCommand | undefined {
  return commands.find((command) => command.id === id);
}

export function runCommand(id: string, context: AppContext): boolean {
  return findCommand(id)?.run(context) ?? false;
}

/** Runs the commands bound to this key in the given pane, in registration order, until one handles it. */
export function runKey(event: KeyboardEvent, pane: Pane, context: AppContext): boolean {
  const name = keyName(event);
  return commands.some(
    (command) => command.key === name && (!command.pane || command.pane === pane) && command.run(context),
  );
}

const punctuation: Record<string, string> = {
  Period: ".",
  Comma: ",",
  Slash: "/",
  Backslash: "\\",
  Minus: "-",
  Equal: "=",
  Backquote: "`",
  BracketLeft: "[",
  BracketRight: "]",
  Semicolon: ";",
  Quote: "'",
  Space: "Space",
};

/** "Mod-Alt-Shift-<key>", using physical keys for digits and punctuation so Shift doesn't change them. */
export function keyName(event: KeyboardEvent): string {
  const key = event.code.startsWith("Digit")
    ? event.code.slice(5)
    : (punctuation[event.code] ?? (event.key.length === 1 ? event.key.toLowerCase() : event.key));
  return [
    event.ctrlKey || event.metaKey ? "Mod-" : "",
    event.altKey ? "Alt-" : "",
    event.shiftKey ? "Shift-" : "",
    key,
  ].join("");
}

/** Human-readable shortcut, e.g. "Ctrl+Shift+8". */
export function shortcutLabel(key: string): string {
  const mac = navigator.platform.startsWith("Mac");
  return key
    .split(/-(?=.)/)
    .map((part) => (part === "Mod" ? (mac ? "Cmd" : "Ctrl") : part.length === 1 ? part.toUpperCase() : part))
    .join("+");
}
