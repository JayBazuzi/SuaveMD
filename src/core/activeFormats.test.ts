import { describe, expect, test } from "vitest";
import { activeFormats } from "./activeFormats.ts";
import { parseCursor } from "./cursorNotation.ts";

function formatsAt(marked: string): string[] {
  const { doc, selection } = parseCursor(marked);
  return [...activeFormats(doc, selection.from)].sort();
}

describe("activeFormats", () => {
  test("plain text has none", () => {
    expect(formatsAt("hel|lo")).toEqual([]);
  });

  test("inside bold", () => {
    expect(formatsAt("a **b|c** d")).toEqual(["bold"]);
  });

  test("outside the markers is not bold", () => {
    expect(formatsAt("a |**bc** d")).toEqual([]);
    expect(formatsAt("a **bc**| d")).toEqual([]);
  });

  test("nested italic in bold", () => {
    expect(formatsAt("**a *b|* c**")).toEqual(["bold", "italic"]);
  });

  test("strikethrough and link", () => {
    expect(formatsAt("~~a|~~ [li|nk](http://x)")).toEqual(["strikethrough"]);
    expect(formatsAt("[li|nk](http://x)")).toEqual(["link"]);
  });

  test("heading level", () => {
    expect(formatsAt("## Ti|tle")).toEqual(["heading2"]);
  });

  test("lists", () => {
    expect(formatsAt("- a|")).toEqual(["bulletList"]);
    expect(formatsAt("1. a|")).toEqual(["numberedList"]);
    expect(formatsAt("- [ ] a|")).toEqual(["bulletList", "taskList"]);
  });

  test("blockquote and code block", () => {
    expect(formatsAt("> qu|ote")).toEqual(["blockquote"]);
    expect(formatsAt("```\nco|de\n```")).toEqual(["codeBlock"]);
  });

  test("table", () => {
    const table = "| a |\n| - |";
    expect([...activeFormats(table, table.indexOf("a"))]).toEqual(["table"]);
  });
});
