import type { Nodes } from "mdast";
import { parseMarkdown } from "./parse.ts";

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

export const toggleBold: Command = toggleDelimiter("**", "strong");
export const toggleItalic: Command = toggleDelimiter("*", "emphasis");
export const toggleStrikethrough: Command = toggleDelimiter("~~", "delete");

const boldItalicRun = 3;

function toggleDelimiter(delimiter: string, type: SpanType): Command {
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
    const span = enclosingSpan(doc, { from, to }, type, length);
    if (span && from === to && to === span.end - length) {
      return { changes: [], selection: { from: span.end, to: span.end } };
    }
    if (span) return unwrapWithin(doc, span, { from, to }, length);
    return {
      changes: [
        { from, to: from, insert: delimiter },
        { from: to, to, insert: delimiter },
      ],
      selection: { from: from + length, to: to + length },
    };
  };
}

type SpanType = "strong" | "emphasis" | "delete";

interface Span {
  start: number;
  end: number;
}

function enclosingSpan(doc: string, { from, to }: Selection, type: SpanType, length: number): Span | undefined {
  let innermost: Span | undefined;
  const visit = (node: Nodes) => {
    const start = node.position?.start.offset ?? 0;
    const end = node.position?.end.offset ?? 0;
    if (node.type === type && start + length <= from && to <= end - length) innermost = { start, end };
    if ("children" in node) node.children.forEach(visit);
  };
  visit(parseMarkdown(doc));
  return innermost;
}

/** Removes formatting from the selection, keeping it on any text in the span outside the selection. */
function unwrapWithin(doc: string, { start, end }: Span, { from, to }: Selection, length: number): Edit {
  const marker = doc.slice(start, start + length);
  const keepBefore = from !== to && from > start + length;
  const keepAfter = from !== to && to < end - length;
  const shift = keepBefore ? length : -length;
  return {
    changes: [
      keepBefore ? { from, to: from, insert: marker } : { from: start, to: start + length, insert: "" },
      keepAfter ? { from: to, to, insert: marker } : { from: end - length, to: end, insert: "" },
    ],
    selection: { from: from + shift, to: to + shift },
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

export interface Line {
  start: number;
  text: string;
}

export function touchedLines(doc: string, { from, to }: Selection): Line[] {
  const lines: Line[] = [];
  let start = 0;
  for (const text of doc.split("\n")) {
    const end = start + text.length;
    const touched = from === to ? from <= end && to >= start : from <= end && (to > start || start === from);
    if (touched && start <= to) lines.push({ start, text });
    start = end + 1;
  }
  return lines;
}

/** Replaces a region of each touched line, and keeps the selection on the same text. */
export function editLines(doc: string, selection: Selection, replace: (lines: Line[]) => Change[]): Edit {
  const changes = replace(touchedLines(doc, selection));
  const shift = (position: number) =>
    changes.reduce((total, c) => {
      if (c.to <= position) return total + c.insert.length - (c.to - c.from);
      if (c.from < position) return total + c.from + c.insert.length - position;
      return total;
    }, position);
  return { changes, selection: { from: shift(selection.from), to: shift(selection.to) } };
}

const headingPrefix = /^(#{1,6})( +|$)/;
const containerPrefix = /^(?:\s*(?:>\s?|[-*+]\s+|\d{1,9}[.)]\s+))*/;
const bulletMarker = /^(\s*)([-*+]) +/;
const numberMarker = /^(\s*)\d+\. +/;

/** Blank lines are skipped, unless the only touched line is blank. */
export function contentLines(lines: Line[]): Line[] {
  const content = lines.filter((line) => line.text.trim() !== "");
  return lines.length === 1 ? lines : content;
}

export function setHeading(level: number): Command {
  return (doc, selection) =>
    editLines(doc, selection, (touched) => {
      const lines = contentLines(touched);
      const containerLength = (line: Line) => (containerPrefix.exec(line.text) as RegExpExecArray)[0].length;
      const headingAfterContainer = (line: Line) => headingPrefix.exec(line.text.slice(containerLength(line)));
      const levelOf = (line: Line) => headingAfterContainer(line)?.[1].length ?? 0;
      const remove = level === 0 || lines.every((line) => levelOf(line) === level);
      const prefix = remove ? "" : "#".repeat(level) + " ";
      return lines.map((line) => {
        const from = line.start + containerLength(line);
        return { from, to: from + (headingAfterContainer(line)?.[0].length ?? 0), insert: prefix };
      });
    });
}

export const toggleBulletList: Command = toggleList(bulletMarker, () => "- ");
export const toggleNumberedList: Command = toggleList(numberMarker, (index) => `${index + 1}. `);

function toggleList(own: RegExp, marker: (index: number) => string): Command {
  const other = own === bulletMarker ? numberMarker : bulletMarker;
  return (doc, selection) =>
    editLines(doc, selection, (touched) => {
      const lines = contentLines(touched);
      const remove = lines.every((line) => own.test(line.text));
      return lines.map((line, index) => {
        const indent = (/^\s*/.exec(line.text) as RegExpExecArray)[0].length;
        const existing = (own.exec(line.text) ?? other.exec(line.text))?.[0].length ?? indent;
        return { from: line.start + indent, to: line.start + existing, insert: remove ? "" : marker(index) };
      });
    });
}

export function applyEdit(doc: string, edit: Edit): string {
  const changes = [...edit.changes].sort((a, b) => b.from - a.from);
  return changes.reduce((text, change) => text.slice(0, change.from) + change.insert + text.slice(change.to), doc);
}
