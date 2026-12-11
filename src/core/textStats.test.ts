import { describe, expect, test } from "vitest";
import { render } from "./render.ts";
import { textStats } from "./textStats.ts";

const runsOf = (markdown: string) => render(markdown).runs;

describe("textStats", () => {
  test("counts the rendered text, not the markup", () => {
    expect(textStats(runsOf("# Hi there\n\nSome **bold** text."))).toEqual({ words: 5, characters: 23 });
  });

  test("counts only the selected part", () => {
    const source = "one two three";
    expect(textStats(runsOf(source), 4, 7)).toEqual({ words: 1, characters: 3 });
  });

  test("empty document", () => {
    expect(textStats(runsOf(""))).toEqual({ words: 0, characters: 0 });
  });
});
