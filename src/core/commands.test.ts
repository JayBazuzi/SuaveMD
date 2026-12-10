import { describe, expect, test } from "vitest";
import { applyEdit, toggleBold, toggleItalic, type Command } from "./commands.ts";
import { parseCursor, showCursor } from "./cursorNotation.ts";

function press(command: Command, marked: string): string {
  const { doc, selection } = parseCursor(marked);
  const edit = command(doc, selection);
  return showCursor(applyEdit(doc, edit), edit.selection);
}

describe("bold", () => {
  test("inserts empty markers around the cursor", () => {
    expect(press(toggleBold, "Hello |")).toBe("Hello **|**");
  });

  test("removes empty markers it just inserted", () => {
    expect(press(toggleBold, "Hello **|**")).toBe("Hello |");
  });

  test("wraps a selection", () => {
    expect(press(toggleBold, "make {this} bold")).toBe("make **{this}** bold");
  });

  test("unwraps a selection inside markers", () => {
    expect(press(toggleBold, "make **{this}** bold")).toBe("make {this} bold");
  });

  test("unwraps a selection that includes the markers", () => {
    expect(press(toggleBold, "make {**this**} bold")).toBe("make {this} bold");
  });

  test("leaves italic behind when removed from bold italic", () => {
    expect(press(toggleBold, "***{this}***")).toBe("*{this}*");
  });
});

describe("italic", () => {
  test("inserts empty markers around the cursor", () => {
    expect(press(toggleItalic, "Hello |")).toBe("Hello *|*");
  });

  test("wraps a selection", () => {
    expect(press(toggleItalic, "make {this} italic")).toBe("make *{this}* italic");
  });

  test("wraps bold text instead of unwrapping it", () => {
    expect(press(toggleItalic, "**{this}**")).toBe("***{this}***");
  });

  test("leaves bold behind when removed from bold italic", () => {
    expect(press(toggleItalic, "***{this}***")).toBe("**{this}**");
  });
});
