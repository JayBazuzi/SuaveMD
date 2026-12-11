import {
  setHeading,
  toggleStrikethrough,
  toggleBold,
  toggleBulletList,
  toggleItalic,
  toggleNumberedList,
} from "../core/commands.ts";
import {
  indentListItems,
  insertHorizontalRule,
  outdentListItems,
  smartEnter,
  toggleBlockquote,
  toggleCodeBlock,
  toggleTaskList,
} from "../core/blocks.ts";
import { insertLink } from "../core/links.ts";
import type { Command } from "../core/commands.ts";
import { registerCommands } from "./commandRegistry.ts";
import type { AppContext } from "./context.ts";

/** Runs a command only if it changes something, so the key can fall through otherwise. */
function runIfEdits(c: AppContext, command: Command): boolean {
  const { from, to } = c.view.state.selection.main;
  if (command(c.view.state.doc.toString(), { from, to }).changes.length === 0) return false;
  return c.runCoreCommand(command);
}

export function setupCommands(): void {
  registerCommands(
    { id: "bold", label: "Bold", group: "Format", key: "Mod-b", run: (c) => c.runCoreCommand(toggleBold) },
    { id: "italic", label: "Italic", group: "Format", key: "Mod-i", run: (c) => c.runCoreCommand(toggleItalic) },
    ...[1, 2, 3, 4, 5, 6].map((level) => ({
      id: `heading${level}`,
      label: `Heading ${level}`,
      group: "Paragraph",
      key: `Mod-${level}`,
      run: (c: AppContext) => c.runCoreCommand(setHeading(level)),
    })),
    {
      id: "paragraph",
      label: "Plain text",
      group: "Paragraph",
      key: "Mod-0",
      run: (c) => c.runCoreCommand(setHeading(0)),
    },
    {
      id: "bulletList",
      label: "Bulleted list",
      group: "Paragraph",
      key: "Mod-Shift-8",
      run: (c) => c.runCoreCommand(toggleBulletList),
    },
    {
      id: "numberedList",
      label: "Numbered list",
      group: "Paragraph",
      key: "Mod-Shift-7",
      run: (c) => c.runCoreCommand(toggleNumberedList),
    },
    {
      id: "strikethrough",
      label: "Strikethrough",
      group: "Format",
      key: "Mod-Shift-x",
      run: (c) => c.runCoreCommand(toggleStrikethrough),
    },
    {
      id: "blockquote",
      label: "Block quote",
      group: "Paragraph",
      key: "Mod-Shift-.",
      run: (c) => c.runCoreCommand(toggleBlockquote),
    },
    {
      id: "codeBlock",
      label: "Code block",
      group: "Paragraph",
      key: "Mod-Alt-c",
      run: (c) => c.runCoreCommand(toggleCodeBlock),
    },
    {
      id: "horizontalRule",
      label: "Horizontal rule",
      group: "Insert",
      run: (c) => c.runCoreCommand(insertHorizontalRule),
    },
    {
      id: "taskList",
      label: "Task list",
      group: "Paragraph",
      key: "Mod-Shift-9",
      run: (c) => c.runCoreCommand(toggleTaskList),
    },
    {
      id: "indent",
      label: "Indent list item",
      group: "Paragraph",
      key: "Tab",
      run: (c) => runIfEdits(c, indentListItems),
    },
    {
      id: "outdent",
      label: "Outdent list item",
      group: "Paragraph",
      key: "Shift-Tab",
      run: (c) => runIfEdits(c, outdentListItems),
    },
    {
      id: "insertTab",
      label: "Insert spaces",
      group: "Edit",
      key: "Tab",
      pane: "source",
      run: (c) =>
        c.runCoreCommand((_doc, { from, to }) => ({
          changes: [{ from, to, insert: "    " }],
          selection: { from: from + 4, to: from + 4 },
        })),
    },
    {
      id: "smartEnter",
      label: "New paragraph",
      group: "Edit",
      key: "Enter",
      pane: "preview",
      run: (c) => c.runCoreCommand(smartEnter),
    },
    { id: "link", label: "Insert link", group: "Insert", key: "Mod-k", run: (c) => c.runCoreCommand(insertLink()) },
  );
}
