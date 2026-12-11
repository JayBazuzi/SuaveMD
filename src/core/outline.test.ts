import { describe, expect, test } from "vitest";
import { currentHeading, headings } from "./outline.ts";

describe("headings", () => {
  test("lists depth, text, and offset", () => {
    expect(headings("# One\n\ntext\n\n## Two *x*\n")).toMatchInlineSnapshot(`
      [
        {
          "depth": 1,
          "offset": 0,
          "text": "One",
        },
        {
          "depth": 2,
          "offset": 13,
          "text": "Two x",
        },
      ]
    `);
  });

  test("ignores # inside code blocks", () => {
    expect(headings("```\n# no\n```\n")).toEqual([]);
  });
});

describe("currentHeading", () => {
  const list = headings("intro\n\n# A\n\ntext\n\n# B\n");

  test("is -1 before the first heading", () => {
    expect(currentHeading(list, 2)).toBe(-1);
  });

  test("is the section containing the offset", () => {
    expect(currentHeading(list, 12)).toBe(0);
    expect(currentHeading(list, 20)).toBe(1);
  });
});
