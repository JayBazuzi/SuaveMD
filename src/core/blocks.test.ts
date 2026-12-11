import { describe, expect, test } from "vitest";
import {
  indentListItems,
  insertHorizontalRule,
  outdentListItems,
  smartEnter,
  toggleBlockquote,
  toggleCodeBlock,
  toggleTaskList,
} from "./blocks.ts";
import { applyEdit, type Command } from "./commands.ts";
import { parseCursor, showCursor } from "./cursorNotation.ts";

function press(command: Command, marked: string): string {
  const { doc, selection } = parseCursor(marked);
  const edit = command(doc, selection);
  return showCursor(applyEdit(doc, edit), edit.selection);
}

describe("blockquote", () => {
  test("quotes every touched line", () => {
    expect(press(toggleBlockquote, "{one\ntwo}")).toBe("> {one\n> two}");
  });

  test("removes quotes when all lines are quoted", () => {
    expect(press(toggleBlockquote, "> one|\n> two")).toBe("one|\n> two");
  });
});

describe("code block", () => {
  test("fences an empty line with the cursor inside", () => {
    expect(press(toggleCodeBlock, "|")).toBe("```\n|\n```");
  });

  test("fences the touched lines", () => {
    expect(press(toggleCodeBlock, "{a\nb}\nc")).toBe("```\n{a\nb}\n```\nc");
  });

  test("removes the fences around the cursor", () => {
    expect(press(toggleCodeBlock, "x\n```js\na|\n```\ny")).toBe("x\na|\ny");
  });
});

describe("horizontal rule", () => {
  test("goes after a paragraph with a blank line between", () => {
    expect(press(insertHorizontalRule, "text|")).toBe("text\n\n---\n|");
  });

  test("goes on an empty document", () => {
    expect(press(insertHorizontalRule, "|")).toBe("---\n|");
  });
});

describe("task list", () => {
  test("converts bullets", () => {
    expect(press(toggleTaskList, "{- one\n2. two}")).toBe("{- [ ] one\n- [ ] two}");
  });

  test("removes when all are tasks", () => {
    expect(press(toggleTaskList, "- [x] on|e")).toBe("on|e");
  });
});

describe("indent", () => {
  test("nests under the previous item", () => {
    expect(press(indentListItems, "- a\n- b|")).toBe("- a\n  - b|");
  });

  test("uses the width of an ordered marker and restarts numbering", () => {
    expect(press(indentListItems, "1. a\n2. b|")).toBe("1. a\n   1. b|");
  });

  test("does nothing outside a list", () => {
    expect(indentListItems("a\nb", { from: 3, to: 3 }).changes).toEqual([]);
  });

  test("does nothing on the first item", () => {
    expect(indentListItems("- a", { from: 3, to: 3 }).changes).toEqual([]);
  });
});

describe("outdent", () => {
  test("moves a nested item out", () => {
    expect(press(outdentListItems, "- a\n  - b|")).toBe("- a\n- b|");
  });

  test("does nothing at the top level", () => {
    expect(outdentListItems("- a", { from: 3, to: 3 }).changes).toEqual([]);
  });
});

describe("smart enter", () => {
  test("continues a bullet list", () => {
    expect(press(smartEnter, "- one|")).toBe("- one\n- |");
  });

  test("continues a numbered list", () => {
    expect(press(smartEnter, "1. one|")).toBe("1. one\n2. |");
  });

  test("continues a task list with an unchecked task", () => {
    expect(press(smartEnter, "- [x] one|")).toBe("- [x] one\n- [ ] |");
  });

  test("ends the list on an empty item", () => {
    expect(press(smartEnter, "- one\n- |")).toBe("- one\n|");
  });

  test("continues a quote and ends it on an empty line", () => {
    expect(press(smartEnter, "> one|")).toBe("> one\n> |");
    expect(press(smartEnter, "> one\n> |")).toBe("> one\n|");
  });

  test("adds a newline in a code block", () => {
    expect(press(smartEnter, "```\na|\n```")).toBe("```\na\n|\n```");
  });

  test("starts a new paragraph after a heading and replaces the selection", () => {
    expect(press(smartEnter, "# Ti{tl}e")).toBe("# Ti\n\n|e");
  });
});
