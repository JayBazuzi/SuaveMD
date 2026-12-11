import { describe, expect, test } from "vitest";
import { parseCursor, showCursor } from "./cursorNotation.ts";
import { render } from "./render.ts";
import { runPositionAt, sourceOffsetAt } from "./runs.ts";

/** Clicks at `|` in the rendered text and shows where the cursor lands in the markdown. */
function clickOn(markdown: string, renderedWithCaret: string): string {
  const { runs } = render(markdown);
  const caret = renderedWithCaret.indexOf("|");
  const rendered = renderedWithCaret.replace("|", "");
  expect(runs.map((run) => run.text).join("")).toBe(rendered);
  let runStart = 0;
  for (const run of runs) {
    if (caret < runStart + run.text.length) {
      const offset = sourceOffsetAt(run, caret - runStart);
      return showCursor(markdown, { from: offset, to: offset });
    }
    runStart += run.text.length;
  }
  const last = runs[runs.length - 1];
  return showCursor(markdown, { from: last.sourceEnd, to: last.sourceEnd });
}

/** Shows where the cursor at `|` in the markdown appears in the rendered text. */
function caretFor(markedMarkdown: string): string {
  const { doc, selection } = parseCursor(markedMarkdown);
  const { runs } = render(doc);
  const position = runPositionAt(runs, selection.from);
  if (!position) return "(no text)";
  return runs
    .map((run, index) =>
      index === position.runIndex
        ? run.text.slice(0, position.offsetInRun) + "|" + run.text.slice(position.offsetInRun)
        : run.text,
    )
    .join("");
}

describe("clicking rendered text", () => {
  test("lands at the same character in plain text", () => {
    expect(clickOn("Hello world", "Hello |world")).toBe("Hello |world");
  });

  test("skips hidden bold markers", () => {
    expect(clickOn("a **bold** word", "a bo|ld word")).toBe("a **bo|ld** word");
  });

  test("lands inside the bold markers at the start of bold text", () => {
    expect(clickOn("a **bold** word", "a |bold word")).toBe("a **|bold** word");
  });

  test("skips backslash escapes", () => {
    expect(clickOn("1\\*2", "1*|2")).toBe("1\\*|2");
  });

  test("lands after a character reference, not inside it", () => {
    expect(clickOn("a &amp; b", "a &| b")).toBe("a &amp;| b");
  });

  test("lands before a character reference, not inside it", () => {
    expect(clickOn("a &amp; b", "a |& b")).toBe("a |&amp; b");
  });

  test("skips GitHub alert markers", () => {
    expect(clickOn("> [!NOTE]\n> Read me", "Read |me")).toBe("> [!NOTE]\n> Read |me");
  });

  test("skips heading markers", () => {
    expect(clickOn("## Title", "Ti|tle")).toBe("## Ti|tle");
  });

  test("skips link syntax", () => {
    expect(clickOn("see [the docs](http://x)", "see the d|ocs")).toBe("see [the d|ocs](http://x)");
  });

  test("lands in fenced code content, not the info string", () => {
    expect(clickOn("```js\njs\n```", "j|s")).toBe("```js\nj|s\n```");
  });
});

describe("cursor in rendered text", () => {
  test("follows the cursor through plain text", () => {
    expect(caretFor("Hel|lo")).toBe("Hel|lo");
  });

  test("shows a cursor before bold markers at the end of the text before them", () => {
    expect(caretFor("a |**bold**")).toBe("a |bold");
  });

  test("shows a cursor inside a heading marker at the start of the heading", () => {
    expect(caretFor("#| Title")).toBe("|Title");
  });

  test("shows a cursor inside a character reference at its start", () => {
    expect(caretFor("a &am|p; b")).toBe("a |& b");
  });
});
