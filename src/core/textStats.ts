import { isOneToOne, type TextRun } from "./runs.ts";

export interface TextStats {
  words: number;
  characters: number;
}

/** Words and characters of the rendered text, or of the part within the source range from..to. */
export function textStats(runs: readonly TextRun[], from?: number, to?: number): TextStats {
  const blocks: string[] = [];
  for (const run of runs) {
    const text = from === undefined || to === undefined ? run.text : selectedText(run, from, to);
    blocks[run.block] = (blocks[run.block] ?? "") + text;
  }
  const text = blocks.filter((block) => block !== undefined).join("\n");
  return {
    words: text.split(/\s+/).filter(Boolean).length,
    characters: [...text.replace(/\n/g, "")].length,
  };
}

function selectedText(run: TextRun, from: number, to: number): string {
  if (isOneToOne(run))
    return run.text.slice(
      Math.max(from, run.sourceStart) - run.sourceStart,
      Math.min(to, run.sourceEnd) - run.sourceStart,
    );
  return run.sourceStart >= from && run.sourceEnd <= to ? run.text : "";
}
