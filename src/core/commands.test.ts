import { describe, expect, test } from "vitest";
import {
  applyEdit,
  setHeading,
  toggleBold,
  toggleBulletList,
  toggleItalic,
  toggleNumberedList,
  toggleStrikethrough,
  type Command,
} from "./commands.ts";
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

describe("bold inside bold text", () => {
  test("steps out of the bold at its end", () => {
    expect(press(toggleBold, "a **bold|** b")).toBe("a **bold**| b");
  });

  test("removes the bold around the cursor", () => {
    expect(press(toggleBold, "a **bo|ld** b")).toBe("a bo|ld b");
  });

  test("removes underscore bold too", () => {
    expect(press(toggleBold, "__bo|ld__")).toBe("bo|ld");
  });

  test("removes the bold around nested italic", () => {
    expect(press(toggleBold, "**a *b|* c**")).toBe("a *b|* c");
  });

  test("unbolds a selection at the start", () => {
    expect(press(toggleBold, "**{Ctr}l+1**")).toBe("{Ctr}**l+1**");
  });

  test("unbolds a selection at the end", () => {
    expect(press(toggleBold, "**Ctr{l+1}**")).toBe("**Ctr**{l+1}");
  });

  test("unbolds a selection in the middle", () => {
    expect(press(toggleBold, "**a{b}c**")).toBe("**a**{b}**c**");
  });
});

describe("italic", () => {
  test("steps out of the italic at its end", () => {
    expect(press(toggleItalic, "*it|* after")).toBe("*it*| after");
  });

  test("removes the italic around the cursor", () => {
    expect(press(toggleItalic, "*it|al*")).toBe("it|al");
  });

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

describe("strikethrough", () => {
  test("wraps a selection", () => {
    expect(press(toggleStrikethrough, "make {this} gone")).toBe("make ~~{this}~~ gone");
  });

  test("removes the strikethrough around the cursor", () => {
    expect(press(toggleStrikethrough, "a ~~go|ne~~ b")).toBe("a go|ne b");
  });
});

describe("heading", () => {
  test("makes the line a heading", () => {
    expect(press(setHeading(2), "Hel|lo")).toBe("## Hel|lo");
  });

  test("replaces an existing level", () => {
    expect(press(setHeading(3), "# Hel|lo")).toBe("### Hel|lo");
  });

  test("toggles off at the same level", () => {
    expect(press(setHeading(2), "## Hel|lo")).toBe("Hel|lo");
  });

  test("level 0 removes the heading", () => {
    expect(press(setHeading(0), "### Hel|lo")).toBe("Hel|lo");
  });

  test("applies to every touched line and keeps the selection", () => {
    expect(press(setHeading(1), "{one\ntwo}\nthree")).toBe("# {one\n# two}\nthree");
  });

  test("skips a line when the selection ends at its start", () => {
    expect(press(setHeading(1), "{one\n}two")).toBe("# {one\n}two");
  });

  test("leaves blank lines alone", () => {
    expect(press(setHeading(1), "{one\n\ntwo}")).toBe("# {one\n\n# two}");
  });

  test("goes inside a list item", () => {
    expect(press(setHeading(2), "- Hel|lo")).toBe("- ## Hel|lo");
  });

  test("goes inside a quote", () => {
    expect(press(setHeading(1), "> ## Hel|lo")).toBe("> # Hel|lo");
  });
});

describe("bullet list", () => {
  test("starts a list on an empty line", () => {
    expect(press(toggleBulletList, "|")).toBe("- |");
  });

  test("bullets every touched line", () => {
    expect(press(toggleBulletList, "{one\ntwo}")).toBe("- {one\n- two}");
  });

  test("replaces numbers and keeps indentation", () => {
    expect(press(toggleBulletList, "  3. Hel|lo")).toBe("  - Hel|lo");
  });

  test("removes markers when all lines are bullets", () => {
    expect(press(toggleBulletList, "{- one\n* two\n\n+ three}")).toBe("{one\ntwo\n\nthree}");
  });
});

describe("numbered list", () => {
  test("numbers touched lines in order, skipping blank ones", () => {
    expect(press(toggleNumberedList, "{one\n\ntwo}")).toBe("1. {one\n\n2. two}");
  });

  test("replaces bullets", () => {
    expect(press(toggleNumberedList, "{- one\n- two}")).toBe("{1. one\n2. two}");
  });

  test("removes markers when all lines are numbered", () => {
    expect(press(toggleNumberedList, "{1. one\n2. two}")).toBe("{one\ntwo}");
  });
});
