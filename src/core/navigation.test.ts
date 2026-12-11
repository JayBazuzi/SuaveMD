import { describe, expect, test } from "vitest";
import { parseCursor, showCursor } from "./cursorNotation.ts";
import {
  blockTextRange,
  characterAfter,
  characterBefore,
  documentEnd,
  documentStart,
  moveLeft,
  moveRight,
  moveWordLeft,
  moveWordRight,
  type SourceRange,
  wordAfter,
  wordAt,
  wordBefore,
} from "./navigation.ts";
import { render } from "./render.ts";
import type { TextRun } from "./runs.ts";

function moved(markedMarkdown: string, move: (runs: TextRun[], sourceOffset: number) => number): string {
  const { doc, selection } = parseCursor(markedMarkdown);
  const offset = move(render(doc).runs, selection.from);
  return showCursor(doc, { from: offset, to: offset });
}

function right(markedMarkdown: string): string {
  return moved(markedMarkdown, moveRight);
}

function left(markedMarkdown: string): string {
  return moved(markedMarkdown, moveLeft);
}

/** Moves right from the document start until it stops, showing every stop. */
function stopsGoingRight(markdown: string): string[] {
  const { runs } = render(markdown);
  const stops = [documentStart(runs)];
  for (let next = moveRight(runs, stops[0]); next !== stops[stops.length - 1]; next = moveRight(runs, next)) {
    stops.push(next);
  }
  return stops.map((offset) => showCursor(markdown, { from: offset, to: offset }));
}

/** Moves left from the document end until it stops, showing every stop. */
function stopsGoingLeft(markdown: string): string[] {
  const { runs } = render(markdown);
  const stops = [documentEnd(runs)];
  for (let next = moveLeft(runs, stops[0]); next !== stops[stops.length - 1]; next = moveLeft(runs, next)) {
    stops.push(next);
  }
  return stops.map((offset) => showCursor(markdown, { from: offset, to: offset }));
}

function selected(
  markedMarkdown: string,
  find: (runs: TextRun[], sourceOffset: number) => { from: number; to: number } | undefined,
): string {
  const { doc, selection } = parseCursor(markedMarkdown);
  const range = find(render(doc).runs, selection.from);
  return range ? showCursor(doc, range) : "(nothing)";
}

function before(markedMarkdown: string): string {
  return selected(markedMarkdown, characterBefore);
}

function after(markedMarkdown: string): string {
  return selected(markedMarkdown, characterAfter);
}

describe("blocks", () => {
  function blocks(markdown: string): string {
    return render(markdown)
      .runs.map((run) => `${run.block}:${run.text}`)
      .join(" ");
  }

  test("each paragraph, heading, and code block is its own block", () => {
    expect(blocks("# Title\n\nSome **bold**\n\n```\ncode\n```")).toMatchInlineSnapshot(
      `"0:Title 1:Some  1:bold 2:code"`,
    );
  });

  test("each tight list item is its own block", () => {
    expect(blocks("- one\n- two")).toMatchInlineSnapshot(`"0:one 1:two"`);
  });

  test("a hard break starts a new block", () => {
    expect(blocks("a\\\nb")).toMatchInlineSnapshot(`"0:a 1:b"`);
  });

  test("inline HTML stays in its paragraph", () => {
    expect(blocks("a <b>x</b>")).toMatchInlineSnapshot(`"0:a  0:<b> 0:x 0:</b>"`);
  });
});

describe("moving right", () => {
  test("goes past the first bold character from before the markers", () => {
    expect(right("a |**bold**")).toBe("a **b|old**");
  });

  test("stops at the end of bold text inside the markers", () => {
    expect(right("**bol|d** x")).toBe("**bold|** x");
  });

  test("goes past the first character after the markers", () => {
    expect(right("**bold|** x")).toBe("**bold** |x");
  });

  test("goes past a character reference in one step", () => {
    expect(right("a |&amp; b")).toBe("a &amp;| b");
  });

  test("stays put at the end of the document", () => {
    expect(right("abc|")).toBe("abc|");
  });

  test("stops at the end of one paragraph and the start of the next", () => {
    expect(stopsGoingRight("ab\n\n## *c*")).toMatchInlineSnapshot(`
      [
        "|ab

      ## *c*",
        "a|b

      ## *c*",
        "ab|

      ## *c*",
        "ab

      ## *|c*",
        "ab

      ## *c|*",
      ]
    `);
  });
});

describe("moving left", () => {
  test("goes past the last bold character from after the markers", () => {
    expect(left("**bold**| x")).toBe("**bol|d** x");
  });

  test("stops at the start of the text after bold", () => {
    expect(left("**bold** x|")).toBe("**bold** |x");
  });

  test("stays put at the start of the document", () => {
    expect(left("|abc")).toBe("|abc");
  });

  test("stops at the start of one list item and the end of the previous one", () => {
    expect(stopsGoingLeft("- a\n- b")).toMatchInlineSnapshot(`
      [
        "- a
      - b|",
        "- a
      - |b",
        "- a|
      - b",
        "- |a
      - b",
      ]
    `);
  });
});

describe("the character after the cursor", () => {
  test("is the next rendered character, skipping bold markers", () => {
    expect(after("a |**bold**")).toBe("a **{b}old**");
  });

  test("is a whole character reference", () => {
    expect(after("a |&amp; b")).toBe("a {&amp;} b");
  });

  test("at the end of a paragraph is the break before the next", () => {
    expect(after("a|\n\n# b")).toBe("a{\n\n# }b");
  });

  test("is nothing at the end of the document", () => {
    expect(after("a|")).toBe("(nothing)");
  });
});

describe("the character before the cursor", () => {
  test("is the previous rendered character, skipping bold markers", () => {
    expect(before("**bold**| x")).toBe("**bol{d}** x");
  });

  test("at the start of a paragraph is the break after the previous", () => {
    expect(before("a\n\n# |b")).toBe("a{\n\n# }b");
  });

  test("is nothing at the start of the document", () => {
    expect(before("|a")).toBe("(nothing)");
  });
});

describe("moving by word", () => {
  function wordRight(markedMarkdown: string): string {
    return moved(markedMarkdown, moveWordRight);
  }

  function wordLeft(markedMarkdown: string): string {
    return moved(markedMarkdown, moveWordLeft);
  }

  test("right goes to the end of the next word", () => {
    expect(wordRight("|one two")).toBe("one| two");
    expect(wordRight("one| two")).toBe("one two|");
  });

  test("right stops at the end of a bold word inside its markers", () => {
    expect(wordRight("a |**bold** x")).toBe("a **bold|** x");
  });

  test("right treats punctuation as its own word", () => {
    expect(wordRight("one|, two")).toBe("one,| two");
  });

  test("right goes from the end of a block to the start of the next", () => {
    expect(wordRight("one|\n\n## two")).toBe("one\n\n## |two");
  });

  test("right stays put at the end of the document", () => {
    expect(wordRight("one|")).toBe("one|");
  });

  test("left goes to the start of the previous word", () => {
    expect(wordLeft("one two|")).toBe("one |two");
    expect(wordLeft("one |two")).toBe("|one two");
  });

  test("left stops at the start of an italic word inside its markers", () => {
    expect(wordLeft("x *italic*| y")).toBe("x *|italic* y");
  });

  test("left goes from the start of a block to the end of the previous", () => {
    expect(wordLeft("- one\n- |two")).toBe("- one|\n- two");
  });
});

describe("deleting by word", () => {
  function deleted(markedMarkdown: string, find: (runs: TextRun[], sourceOffset: number) => SourceRange[]): string {
    const { doc, selection } = parseCursor(markedMarkdown);
    const ranges = find(render(doc).runs, selection.from);
    return ranges.reduceRight((text, { from, to }) => text.slice(0, from) + text.slice(to), doc);
  }

  test("backward deletes the word before the cursor", () => {
    expect(deleted("one two|", wordBefore)).toBe("one ");
  });

  test("forward deletes the word after the cursor and the spaces before it", () => {
    expect(deleted("one| two three", wordAfter)).toBe("one three");
  });

  test("deletes only visible text, leaving the markers", () => {
    expect(deleted("a **bold**|", wordBefore)).toBe("a ****");
  });

  test("deletes visible text on both sides of markers", () => {
    expect(deleted("|**bo**ld x", wordAfter)).toBe("**** x");
  });
});

describe("the word at the cursor", () => {
  function word(markedMarkdown: string): string {
    return selected(markedMarkdown, wordAt);
  }

  test("is the whole word around the cursor", () => {
    expect(word("one t|wo three")).toBe("one {two} three");
  });

  test("is the word before the cursor at its end", () => {
    expect(word("one two| three")).toBe("one {two} three");
  });

  test("is inside the markers of a bold word", () => {
    expect(word("a **bo|ld** c")).toBe("a **{bold}** c");
  });

  test("is a run of spaces between words", () => {
    expect(word("one |  two")).toBe("one{   }two");
  });
});

describe("the text of the block at the cursor", () => {
  function block(markedMarkdown: string): string {
    return selected(markedMarkdown, blockTextRange);
  }

  test("is the paragraph's text", () => {
    expect(block("# Title\n\nSome **bo|ld** text\n\nNext")).toBe("# Title\n\n{Some **bold** text}\n\nNext");
  });

  test("is the heading's text without its marker", () => {
    expect(block("# Ti|tle\n\nText")).toBe("# {Title}\n\nText");
  });

  test("is one list item's text", () => {
    expect(block("- one\n- t|wo\n- three")).toBe("- one\n- {two}\n- three");
  });
});
