import { describe, expect, test } from "vitest";
import { applyEdit, type Command } from "./commands.ts";
import { parseCursor, showCursor } from "./cursorNotation.ts";
import { insertLink, isUrl, linkSelection } from "./links.ts";

function press(command: Command, marked: string): string {
  const { doc, selection } = parseCursor(marked);
  const edit = command(doc, selection);
  return showCursor(applyEdit(doc, edit), edit.selection);
}

describe("insertLink", () => {
  test("puts the cursor in the text when nothing is selected", () => {
    expect(press(insertLink(), "a |b")).toBe("a [|]()b");
  });

  test("moves to the URL when text is selected", () => {
    expect(press(insertLink(), "a {text} b")).toBe("a [text](|) b");
  });

  test("puts the cursor after a link given a URL", () => {
    expect(press(insertLink("http://x.y"), "a {text} b")).toBe("a [text](http://x.y)| b");
  });
});

describe("linkSelection", () => {
  test("links a selection", () => {
    expect(press(linkSelection("http://x.y"), "{text}")).toBe("[text](http://x.y)|");
  });

  test("inserts the URL as text with no selection", () => {
    expect(press(linkSelection("http://x.y"), "a |")).toBe("a http://x.y|");
  });
});

test("recognizes URLs", () => {
  expect([isUrl("https://a.b/c"), isUrl("mailto:a@b.c"), isUrl("a b"), isUrl("hello")]).toEqual([
    true,
    true,
    false,
    false,
  ]);
});
