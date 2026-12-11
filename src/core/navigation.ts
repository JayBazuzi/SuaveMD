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
