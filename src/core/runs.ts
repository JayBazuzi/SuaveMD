export interface TextRun {
  text: string;
  sourceStart: number;
  sourceEnd: number;
  /** Index of the block (paragraph, heading, code block, line after a hard break) the run is rendered in. */
  block: number;
}

export interface RunPosition {
  runIndex: number;
  offsetInRun: number;
}

export function sourceOffsetAt(run: TextRun, offsetInRun: number): number {
  if (isOneToOne(run)) return run.sourceStart + offsetInRun;
  return offsetInRun >= run.text.length ? run.sourceEnd : run.sourceStart;
}

export function runPositionAt(runs: TextRun[], sourceOffset: number): RunPosition | undefined {
  let nearest: RunPosition | undefined;
  let nearestDistance = Infinity;
  for (const [runIndex, run] of runs.entries()) {
    if (run.sourceStart <= sourceOffset && sourceOffset <= run.sourceEnd) {
      return { runIndex, offsetInRun: offsetInRunAt(run, sourceOffset) };
    }
    const distance = sourceOffset < run.sourceStart ? run.sourceStart - sourceOffset : sourceOffset - run.sourceEnd;
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearest = { runIndex, offsetInRun: sourceOffset < run.sourceStart ? 0 : run.text.length };
    }
  }
  return nearest;
}

function offsetInRunAt(run: TextRun, sourceOffset: number): number {
  if (isOneToOne(run)) return sourceOffset - run.sourceStart;
  return sourceOffset >= run.sourceEnd ? run.text.length : 0;
}

export function isOneToOne(run: TextRun): boolean {
  return run.text.length === run.sourceEnd - run.sourceStart;
}

const characterReference = /^&(?:#[0-9]{1,7}|#[xX][0-9a-fA-F]{1,6}|[A-Za-z][A-Za-z0-9]{1,31});/;

/**
 * Splits `value` (text as rendered) into runs that each map to a stretch of
 * `source` between `from` and `to`, skipping markup the parser removed,
 * such as backslash escapes and indentation.
 */
export function alignRuns(source: string, from: number, to: number, value: string, block = 0): TextRun[] {
  const runs: TextRun[] = [];
  let current: TextRun | undefined;
  let p = from;
  let i = 0;
  while (i < value.length) {
    const ch = value[i];
    let matched = false;
    while (p < to) {
      const reference = source[p] === "&" ? characterReference.exec(source.slice(p, Math.min(to, p + 40))) : null;
      if (reference) {
        const length = isHighSurrogate(ch) ? 2 : 1;
        current = {
          text: value.slice(i, i + length),
          sourceStart: p,
          sourceEnd: p + reference[0].length,
          block,
        };
        runs.push(current);
        p += reference[0].length;
        i += length;
        current = undefined;
        matched = true;
        break;
      }
      if (source[p] === ch) {
        if (current && current.sourceEnd === p && isOneToOne(current)) {
          current.text += ch;
          current.sourceEnd++;
        } else {
          current = { text: ch, sourceStart: p, sourceEnd: p + 1, block };
          runs.push(current);
        }
        p++;
        i++;
        matched = true;
        break;
      }
      p++;
    }
    if (!matched) {
      runs.push({ text: value.slice(i), sourceStart: to, sourceEnd: to, block });
      break;
    }
  }
  return runs;
}

function isHighSurrogate(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return code >= 0xd800 && code <= 0xdbff;
}
