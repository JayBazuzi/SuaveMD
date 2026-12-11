import { expect, test } from "vitest";
import { aiInstructions } from "./aiInstructions.ts";

test("finds lines with @ai", () => {
  expect(aiInstructions("# Title\n\n@ai make this friendlier\n\n- item @ai sort these\n")).toMatchInlineSnapshot(`
    [
      {
        "line": 2,
        "text": "@ai make this friendlier",
      },
      {
        "line": 4,
        "text": "- item @ai sort these",
      },
    ]
  `);
});

test("ignores @ai inside a word or address", () => {
  expect(aiInstructions("mail@ai.com and @aim\n")).toEqual([]);
});
