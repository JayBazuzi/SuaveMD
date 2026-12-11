import { expect, test } from "vitest";
import { applyEdit } from "./commands.ts";
import { parseCursor, showCursor } from "./cursorNotation.ts";
import { insertTranscript } from "./voice.ts";

function dictate(transcript: string, marked: string): string {
  const { doc, selection } = parseCursor(marked);
  const edit = insertTranscript(transcript)(doc, selection);
  return showCursor(applyEdit(doc, edit), edit.selection);
}

test("inserts dictation at the cursor", () => {
  expect(dictate(" Hello world.", "|")).toBe("Hello world.|");
});

test("adds a space after a word", () => {
  expect(dictate("second sentence.", "First.| More")).toBe("First. second sentence.| More");
});

test("replaces the selection", () => {
  expect(dictate("good", "a {bad} idea")).toBe("a good| idea");
});

test("drops non-speech markers", () => {
  expect(dictate(" [BLANK_AUDIO]", "text|")).toBe("text|");
  expect(dictate("(wind blowing) Hi.", "|")).toBe("Hi.|");
});

test("turns speech that starts with AI into an @ai line after the cursor's line", () => {
  expect(dictate(" AI, make this a table.", "Some {text} here\nNext")).toBe(
    "Some {text} here\n@ai make this a table.\nNext",
  );
  expect(dictate("Hey A.I. fix the typos", "Las|t line")).toBe("Las|t line\n@ai fix the typos");
});

test("doesn't treat words starting with ai as AI", () => {
  expect(dictate("Aim high.", "|")).toBe("Aim high.|");
});
