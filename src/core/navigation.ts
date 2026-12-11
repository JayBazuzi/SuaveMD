import { isOneToOne, runPositionAt, sourceOffsetAt, type TextRun } from "./runs.ts";

export interface SourceRange {
  from: number;
  to: number;
}

/**
 * Moves the cursor one rendered character right. Where two runs of the same
 * block meet there is one caret stop, so hidden markup is never a stop.
 */
export function moveRight(runs: TextRun[], sourceOffset: number): number {
  const position = runPositionAt(runs, sourceOffset);
  if (!position) return sourceOffset;
  const run = runs[position.runIndex];
  if (position.offsetInRun < run.text.length) return sourceOffsetAt(run, oneRight(run, position.offsetInRun));
  const next = runs[position.runIndex + 1];
  if (!next) return sourceOffset;
  if (next.block !== run.block) return next.sourceStart;
  return sourceOffsetAt(next, oneRight(next, 0));
}

export function moveLeft(runs: TextRun[], sourceOffset: number): number {
  const position = runPositionAt(runs, sourceOffset);
  if (!position) return sourceOffset;
  const run = runs[position.runIndex];
  if (position.offsetInRun > 0) return sourceOffsetAt(run, oneLeft(run, position.offsetInRun));
  const previous = runs[position.runIndex - 1];
  if (!previous) return sourceOffset;
  if (previous.block !== run.block) return previous.sourceEnd;
  return sourceOffsetAt(previous, oneLeft(previous, previous.text.length));
}

/** The source of the rendered character after the cursor, or of the break between blocks. */
export function characterAfter(runs: TextRun[], sourceOffset: number): SourceRange | undefined {
  const position = runPositionAt(runs, sourceOffset);
  if (!position) return undefined;
  const run = runs[position.runIndex];
  if (position.offsetInRun < run.text.length) return characterAt(run, position.offsetInRun);
  const next = runs[position.runIndex + 1];
  if (!next) return undefined;
  if (next.block !== run.block) return { from: run.sourceEnd, to: next.sourceStart };
  return characterAt(next, 0);
}

/** The source of the rendered character before the cursor, or of the break between blocks. */
export function characterBefore(runs: TextRun[], sourceOffset: number): SourceRange | undefined {
  const position = runPositionAt(runs, sourceOffset);
  if (!position) return undefined;
  const run = runs[position.runIndex];
  if (position.offsetInRun > 0) return characterAt(run, oneLeft(run, position.offsetInRun));
  const previous = runs[position.runIndex - 1];
  if (!previous) return undefined;
  if (previous.block !== run.block) return { from: previous.sourceEnd, to: run.sourceStart };
  return characterAt(previous, oneLeft(previous, previous.text.length));
}

export function moveWordRight(runs: TextRun[], sourceOffset: number): number {
  const rendered = renderedText(runs);
  const index = rendered.indexAt(sourceOffset);
  const end = wordEndAfter(rendered.text, index);
  return end === index ? sourceOffset : rendered.sourceAtWordEnd(end);
}

export function moveWordLeft(runs: TextRun[], sourceOffset: number): number {
  const rendered = renderedText(runs);
  const index = rendered.indexAt(sourceOffset);
  const start = wordStartBefore(rendered.text, index);
  return start === index ? sourceOffset : rendered.sourceAtWordStart(start);
}

/** The source of the visible characters from the cursor to the end of the word after it. */
export function wordAfter(runs: TextRun[], sourceOffset: number): SourceRange[] {
  const rendered = renderedText(runs);
  const index = rendered.indexAt(sourceOffset);
  return rendered.sourceOfCharacters(index, wordEndAfter(rendered.text, index));
}

/** The source of the visible characters from the start of the word before the cursor to the cursor. */
export function wordBefore(runs: TextRun[], sourceOffset: number): SourceRange[] {
  const rendered = renderedText(runs);
  const index = rendered.indexAt(sourceOffset);
  return rendered.sourceOfCharacters(wordStartBefore(rendered.text, index), index);
}

/** The word, run of spaces, or run of punctuation at the cursor, as a double-click selects it. */
export function wordAt(runs: TextRun[], sourceOffset: number): SourceRange {
  const { text, indexAt, sourceAtWordStart, sourceAtWordEnd } = renderedText(runs);
  const index = indexAt(sourceOffset);
  const sides = [characterKind(text[index] ?? "\n"), characterKind(text[index - 1] ?? "\n")];
  const kind = sides.find((side) => side === "word") ?? sides.find((side) => side !== "break");
  if (!kind) return { from: sourceOffset, to: sourceOffset };
  let start = index;
  while (start > 0 && characterKind(text[start - 1]) === kind) start--;
  let end = index;
  while (end < text.length && characterKind(text[end]) === kind) end++;
  return { from: sourceAtWordStart(start), to: sourceAtWordEnd(end) };
}

/** The rendered text of the block (paragraph, heading, list item, ...) at the cursor, as a triple-click selects it. */
export function blockTextRange(runs: TextRun[], sourceOffset: number): SourceRange {
  const position = runPositionAt(runs, sourceOffset);
  if (!position) return { from: sourceOffset, to: sourceOffset };
  const block = runs.filter((run) => run.block === runs[position.runIndex].block);
  return { from: block[0].sourceStart, to: block[block.length - 1].sourceEnd };
}

type CharacterKind = "word" | "space" | "punctuation" | "break";

function characterKind(character: string): CharacterKind {
  if (character === "\n") return "break";
  if (/\s/.test(character)) return "space";
  return /[\p{L}\p{N}_]/u.test(character) ? "word" : "punctuation";
}

function wordEndAfter(text: string, index: number): number {
  if (text[index] === "\n") return index + 1;
  let end = index;
  while (end < text.length && characterKind(text[end]) === "space") end++;
  const kind = characterKind(text[end] ?? "\n");
  if (kind === "break") return end;
  while (end < text.length && characterKind(text[end]) === kind) end++;
  return end;
}

function wordStartBefore(text: string, index: number): number {
  if (text[index - 1] === "\n") return index - 1;
  let start = index;
  while (start > 0 && characterKind(text[start - 1]) === "space") start--;
  const kind = characterKind(text[start - 1] ?? "\n");
  if (kind === "break") return start;
  while (start > 0 && characterKind(text[start - 1]) === kind) start--;
  return start;
}

/**
 * The whole document's rendered text, with a newline between blocks, and the
 * source range of each of its characters.
 */
function renderedText(runs: TextRun[]) {
  let text = "";
  const characterSources: SourceRange[] = [];
  const runStarts: number[] = [];
  for (const [index, run] of runs.entries()) {
    const previous = runs[index - 1];
    if (previous && previous.block !== run.block) {
      text += "\n";
      characterSources.push({ from: previous.sourceEnd, to: run.sourceStart });
    }
    runStarts.push(text.length);
    text += run.text;
    for (let i = 0; i < run.text.length; i++) {
      characterSources.push({ from: sourceOffsetAt(run, i), to: sourceOffsetAt(run, i + 1) });
    }
  }
  return {
    text,
    indexAt(sourceOffset: number): number {
      const position = runPositionAt(runs, sourceOffset);
      return position ? runStarts[position.runIndex] + position.offsetInRun : 0;
    },
    /** The source offset of a caret after the character before `index`, inside markup that wraps that character. */
    sourceAtWordEnd(index: number): number {
      return index > 0 ? characterSources[index - 1].to : (runs[0]?.sourceStart ?? 0);
    },
    /** The source offset of a caret before the character at `index`, inside markup that wraps that character. */
    sourceAtWordStart(index: number): number {
      return index < text.length ? characterSources[index].from : (runs[runs.length - 1]?.sourceEnd ?? 0);
    },
    sourceOfCharacters(from: number, to: number): SourceRange[] {
      const ranges: SourceRange[] = [];
      for (const { from: start, to: end } of characterSources.slice(from, to)) {
        const last = ranges[ranges.length - 1];
        if (last && last.to === start) last.to = end;
        else ranges.push({ from: start, to: end });
      }
      return ranges;
    },
  };
}

export function documentStart(runs: TextRun[]): number {
  return runs[0]?.sourceStart ?? 0;
}

export function documentEnd(runs: TextRun[]): number {
  return runs[runs.length - 1]?.sourceEnd ?? 0;
}

function oneRight(run: TextRun, offsetInRun: number): number {
  return isOneToOne(run) ? offsetInRun + 1 : run.text.length;
}

function oneLeft(run: TextRun, offsetInRun: number): number {
  return isOneToOne(run) ? offsetInRun - 1 : 0;
}

function characterAt(run: TextRun, offsetInRun: number): SourceRange {
  const from = sourceOffsetAt(run, offsetInRun);
  return { from, to: sourceOffsetAt(run, oneRight(run, offsetInRun)) };
}
