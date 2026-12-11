import { ChangeSet, Text } from "@codemirror/state";
import { describe, expect, test } from "vitest";
import { formatMarkdown } from "./format.ts";

async function format(marked: string, cursorMark = "|"): Promise<string> {
  const cursor = marked.indexOf(cursorMark);
  const doc = marked.slice(0, cursor) + marked.slice(cursor + cursorMark.length);
  const result = await formatMarkdown(doc, { anchor: cursor, head: cursor });
  if (!result) return marked;
  const changes = ChangeSet.of(result.changes, doc.length);
  const formatted = changes.apply(Text.of(doc.split("\n"))).toString();
  const newCursor = changes.mapPos(cursor, -1);
  return formatted.slice(0, newCursor) + cursorMark + formatted.slice(newCursor);
}

/** Tables are full of `|`, so these tests mark the cursor with `‸`. */
function formatTable(marked: string): Promise<string> {
  return format(marked, "‸");
}

describe("leaves alone what the user is typing", () => {
  test.each([
    ["the space before the next word", "hello |"],
    ["an empty bullet", "- |"],
    ["an empty numbered item", "1. |"],
    ["an empty line after a paragraph", "para\n\n|"],
    ["an empty line after a heading", "# Title\n\n|"],
    ["empty bold markers", "Hello **|**"],
    ["empty italic markers", "Hello *|*"],
    ["empty strikethrough markers", "Hello ~~|~~"],
    ["an empty link", "Hello [](|)"],
    ["half-typed italic", "Hello *wor|"],
  ])("%s", async (_, marked) => {
    expect(await format(marked + "\n")).toBe(marked + "\n");
  });

  test("adds the final newline after the cursor", async () => {
    expect(await format("hello|")).toBe("hello|\n");
  });
});

describe("formats the rest of the document", () => {
  test("bullets", async () => {
    expect(await format("* a\n* b\n\n|")).toBe("- a\n- b\n\n|\n");
  });

  test("bullets in the list with the cursor", async () => {
    expect(await format("* a\n* |")).toBe("- a\n- |\n");
  });

  test("bullets with the cursor at the start of an item", async () => {
    expect(await format("* a\n|* b\n")).toBe("- a\n|- b\n");
  });

  test("setext headings", async () => {
    expect(await format("Title\n=====\n\nSubtitle\n---\n\n|")).toBe("# Title\n\n## Subtitle\n\n|\n");
  });

  test("trailing spaces on other lines", async () => {
    expect(await format("a \nb|\n")).toBe("a\nb|\n");
  });
});

describe("tables", () => {
  test("aligns the pipes", async () => {
    expect(await formatTable("|a|b|\n|-|-|\n|xxx|y|\n\n‸")).toMatchInlineSnapshot(`
      "| a   | b   |
      | --- | --- |
      | xxx | y   |

      ‸
      "
    `);
  });

  test("aligns the row with the cursor, padding after the cursor", async () => {
    expect(await formatTable("|a|b|\n|-|-|\n|xxx‸|y|\n")).toMatchInlineSnapshot(`
      "| a   | b   |
      | --- | --- |
      | xxx‸ | y   |
      "
    `);
  });

  test("keeps a space just typed in a cell", async () => {
    expect(await formatTable("| a | b |\n| - | - |\n| x ‸| y |\n")).toMatchInlineSnapshot(`
      "| a   | b   |
      | --- | --- |
      | x ‸  | y   |
      "
    `);
  });
});
