export interface Selection {
  from: number;
  to: number;
}

export interface Change {
  from: number;
  to: number;
  insert: string;
}

/** Changes are in the original document's coordinates; the selection is in the new document's. */
export interface Edit {
  changes: Change[];
  selection: Selection;
}

export type Command = (doc: string, selection: Selection) => Edit;

export const toggleBold: Command = toggleDelimiter("**");
export const toggleItalic: Command = toggleDelimiter("*");

const boldItalicRun = 3;

function toggleDelimiter(delimiter: string): Command {
  const length = delimiter.length;
  const ch = delimiter[0];
  const isToggleableRun = (before: number, after: number) =>
    before === after && (before === length || before === boldItalicRun);

  return (doc, { from, to }) => {
    if (isToggleableRun(runBefore(doc, from, ch), runAfter(doc, to, ch))) {
      return {
        changes: [
          { from: from - length, to: from, insert: "" },
          { from: to, to: to + length, insert: "" },
        ],
        selection: { from: from - length, to: to - length },
      };
    }
    const selectionHoldsDelimiters =
      to - from >= 2 * length &&
      isToggleableRun(Math.min(runAfter(doc, from, ch), to - from), Math.min(runBefore(doc, to, ch), to - from));
    if (selectionHoldsDelimiters) {
      return {
        changes: [
          { from, to: from + length, insert: "" },
          { from: to - length, to, insert: "" },
        ],
        selection: { from, to: to - 2 * length },
      };
    }
    return {
      changes: [
        { from, to: from, insert: delimiter },
        { from: to, to, insert: delimiter },
      ],
      selection: { from: from + length, to: to + length },
    };
  };
}

function runBefore(doc: string, position: number, ch: string): number {
  let count = 0;
  while (position - count > 0 && doc[position - count - 1] === ch) count++;
  return count;
}

function runAfter(doc: string, position: number, ch: string): number {
  let count = 0;
  while (position + count < doc.length && doc[position + count] === ch) count++;
  return count;
}

export function applyEdit(doc: string, edit: Edit): string {
  const changes = [...edit.changes].sort((a, b) => b.from - a.from);
  return changes.reduce((text, change) => text.slice(0, change.from) + change.insert + text.slice(change.to), doc);
}
