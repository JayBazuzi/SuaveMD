import {
  contentLines,
  editLines,
  touchedLines,
  type Command,
  type Edit,
  type Line,
  type Selection,
} from "./commands.ts";

const quoteMarker = /^>[ \t]?/;
const taskMarker = /^(\s*)[-*+] \[[ xX]\] +/;
const listMarker = /^(\s*)([-*+]|\d{1,9}[.)]) +/;
const fenceLine = /^\s*(```|~~~)/;
const noEdit = (selection: Selection): Edit => ({ changes: [], selection });

export const toggleBlockquote: Command = (doc, selection) =>
  editLines(doc, selection, (touched) => {
    const lines = contentLines(touched);
    const remove = lines.every((line) => quoteMarker.test(line.text));
    return lines.map((line) => ({
      from: line.start,
      to: line.start + (remove ? (quoteMarker.exec(line.text) as RegExpExecArray)[0].length : 0),
      insert: remove ? "" : "> ",
    }));
  });

export const toggleTaskList: Command = (doc, selection) =>
  editLines(doc, selection, (touched) => {
    const lines = contentLines(touched);
    const remove = lines.every((line) => taskMarker.test(line.text));
    return lines
      .filter((line) => remove || !taskMarker.test(line.text))
      .map((line) => {
        const indent = (/^\s*/.exec(line.text) as RegExpExecArray)[0].length;
        const existing = (taskMarker.exec(line.text) ?? listMarker.exec(line.text))?.[0].length ?? indent;
        return { from: line.start + indent, to: line.start + existing, insert: remove ? "" : "- [ ] " };
      });
  });

interface Fence {
  open: Line;
  close?: Line;
}

function fencedBlockAt(doc: string, position: number): Fence | undefined {
  let open: Line | undefined;
  let start = 0;
  for (const text of doc.split("\n")) {
    const line = { start, text };
    const end = start + text.length;
    if (fenceLine.test(text)) {
      if (!open) open = line;
      else {
        if (open.start <= position && position <= end) return { open, close: line };
        open = undefined;
      }
    }
    start = end + 1;
  }
  return open && open.start <= position ? { open } : undefined;
}

export const toggleCodeBlock: Command = (doc, { from, to }) => {
  const fence = fencedBlockAt(doc, from);
  if (fence) {
    const { open, close } = fence;
    const openLength = open.text.length + 1;
    const changes = [{ from: open.start, to: open.start + openLength, insert: "" }];
    if (close) changes.push({ from: close.start - 1, to: close.start + close.text.length, insert: "" });
    const shift = (position: number) => Math.max(position - openLength, open.start);
    return { changes, selection: { from: shift(from), to: shift(to) } };
  }
  const lines = touchedLines(doc, { from, to });
  const first = lines[0];
  const last = lines[lines.length - 1];
  const lastEnd = last.start + last.text.length;
  if (first.start === lastEnd) {
    return {
      changes: [{ from: lastEnd, to: lastEnd, insert: "```\n\n```" }],
      selection: { from: from + 4, to: to + 4 },
    };
  }
  return {
    changes: [
      { from: first.start, to: first.start, insert: "```\n" },
      { from: last.start + last.text.length, to: last.start + last.text.length, insert: "\n```" },
    ],
    selection: { from: from + 4, to: to + 4 },
  };
};

export const insertHorizontalRule: Command = (doc, { from, to }) => {
  const before = doc.slice(0, from);
  const after = doc.slice(to);
  const lead = before === "" || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
  const rule = lead + "---\n";
  const trail = after === "" || after.startsWith("\n") ? "" : "\n";
  return {
    changes: [{ from, to, insert: rule + trail }],
    selection: { from: from + rule.length, to: from + rule.length },
  };
};

function markerOf(line: Line) {
  const match = listMarker.exec(line.text);
  return match ? { indent: match[1].length, width: match[0].length - match[1].length } : undefined;
}

function previousListLine(doc: string, before: Line): Line | undefined {
  const lines: Line[] = [];
  let start = 0;
  for (const text of doc.slice(0, before.start).split("\n")) {
    lines.push({ start, text });
    start += text.length + 1;
  }
  return lines.reverse().find((line) => markerOf(line));
}

function listLines(doc: string, selection: Selection): Line[] | undefined {
  const lines = contentLines(touchedLines(doc, selection));
  return lines.length > 0 && lines.every((line) => markerOf(line)) ? lines : undefined;
}

export const indentListItems: Command = (doc, selection) => {
  const lines = listLines(doc, selection);
  const parent = lines && previousListLine(doc, lines[0]);
  if (!lines || !parent) return noEdit(selection);
  const width = (markerOf(parent) as { width: number }).width;
  const isChild = (markerOf(parent) as { indent: number }).indent <= (markerOf(lines[0]) as { indent: number }).indent;
  return editLines(doc, selection, () =>
    lines.flatMap((line, index) => {
      const indent = markerOf(line)!.indent;
      const spaces = " ".repeat(isChild ? width : 2);
      const number = /^\d{1,9}/.exec(line.text.slice(indent));
      if (!number || !isChild) return [{ from: line.start, to: line.start, insert: spaces }];
      const end = line.start + indent + number[0].length;
      return [{ from: line.start, to: end, insert: spaces + line.text.slice(0, indent) + (index + 1) }];
    }),
  );
};

export const outdentListItems: Command = (doc, selection) => {
  const lines = listLines(doc, selection);
  if (!lines) return noEdit(selection);
  return editLines(doc, selection, () =>
    lines
      .filter((line) => markerOf(line)!.indent > 0)
      .map((line) => {
        const indent = markerOf(line)!.indent;
        const parent = previousListLine(doc, line);
        const parentWidth = parent && (markerOf(parent)!.indent < indent ? markerOf(parent)!.width : 0);
        return { from: line.start, to: line.start + Math.min(indent, parentWidth || 4), insert: "" };
      }),
  );
};

const smartListMarker = /^(\s*)(?:([-*+])|(\d{1,9})([.)])) +(\[[ xX]\] +)?/;
const quotePrefix = /^\s*(?:>[ \t]?)+/;

/** Enter in the preview: continues lists and quotes, otherwise starts a new paragraph. */
export const smartEnter: Command = (doc, { from, to }) => {
  const replace = (insert: string): Edit => ({
    changes: [{ from, to, insert }],
    selection: { from: from + insert.length, to: from + insert.length },
  });
  const fence = fencedBlockAt(doc, from);
  if (fence && fence.open.start + fence.open.text.length < from) return replace("\n");
  const line = touchedLines(doc, { from, to: from })[0];
  const endCursor = from === to;
  const endOfEmptyItem = (prefixLength: number) =>
    endCursor && line.text.slice(prefixLength).trim() === "" && from >= line.start + prefixLength;
  const endBlock = (): Edit => ({
    changes: [{ from: line.start, to: line.start + line.text.length, insert: "" }],
    selection: { from: line.start, to: line.start },
  });
  const item = smartListMarker.exec(line.text);
  if (item && from - line.start >= item[0].length) {
    if (endOfEmptyItem(item[0].length)) return endBlock();
    const bullet = item[2] ?? `${Number(item[3]) + 1}${item[4]}`;
    return replace(`\n${item[1]}${bullet} ${item[5] ? "[ ] " : ""}`);
  }
  const quote = quotePrefix.exec(line.text);
  if (quote && from - line.start >= quote[0].length) {
    if (endOfEmptyItem(quote[0].length)) return endBlock();
    return replace("\n" + (quote[0].endsWith(" ") ? quote[0] : quote[0] + " "));
  }
  return replace("\n\n");
};
