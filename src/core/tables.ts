import type { Table as TableNode } from "mdast";
import type { Edit, Selection } from "./commands.ts";
import { parseMarkdown } from "./parse.ts";

/** Like a Command, but returns undefined when the selection isn't in a table. */
export type TableCommand = (doc: string, selection: Selection) => Edit | undefined;

type Alignment = "left" | "right" | "center" | null;

interface Table {
  from: number;
  to: number;
  /** What comes before each row on its line, such as indentation or "> ". */
  prefix: string;
  alignments: Alignment[];
  /** The header row first, then the body rows; the delimiter row is not included. */
  rows: string[][];
}

interface CellPosition {
  row: number;
  column: number;
}

interface CellSpan {
  start: number;
  end: number;
}

export function insertTable(rows: number, columns: number): (doc: string, selection: Selection) => Edit {
  return (doc, selection) => {
    const to = tableAt(doc, selection.to)?.to ?? selection.to;
    const lineEnd = doc.indexOf("\n", to);
    const at = lineEnd === -1 ? doc.length : lineEnd;
    const lineStart = doc.lastIndexOf("\n", at - 1) + 1;
    const position = doc.slice(lineStart, at).trim() === "" ? lineStart : at;
    const before = doc.slice(0, position);
    const after = doc.slice(position);
    const leading = before === "" || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
    const trailing = after === "" || after.startsWith("\n\n") ? "" : after.startsWith("\n") ? "\n" : "\n\n";
    const header = Array.from({ length: columns }, (_, index) => `Column ${index + 1}`);
    const body = Array.from({ length: rows - 1 }, () => Array<string>(columns).fill(""));
    const table: Table = {
      from: 0,
      to: 0,
      prefix: "",
      alignments: Array<Alignment>(columns).fill(null),
      rows: [header, ...body],
    };
    const { text, contentAt } = layout(table);
    const firstCell = contentAt({ row: 0, column: 0 });
    const offset = position + leading.length;
    return {
      changes: [{ from: position, to: position, insert: leading + text + trailing }],
      selection: { from: offset + firstCell.from, to: offset + firstCell.to },
    };
  };
}

export const tableNextCell: TableCommand = tableEdit((table, { row, column }) => {
  if (column + 1 < columnCount(table)) return { row, column: column + 1 };
  if (row + 1 === table.rows.length) table.rows.push(emptyRow(table));
  return { row: row + 1, column: 0 };
});

export const tablePreviousCell: TableCommand = tableEdit((table, { row, column }) => {
  if (column > 0) return { row, column: column - 1 };
  if (row > 0) return { row: row - 1, column: columnCount(table) - 1 };
  return { row, column };
});

export const addTableRow: TableCommand = tableEdit((table, { row, column }) => {
  table.rows.splice(row + 1, 0, emptyRow(table));
  return { row: row + 1, column };
});

export const deleteTableRow: TableCommand = tableEdit((table, { row, column }) => {
  if (row === 0) return undefined;
  table.rows.splice(row, 1);
  return { row: Math.min(row, table.rows.length - 1), column };
});

export const addTableColumn: TableCommand = tableEdit((table, { row, column }) => {
  table.alignments.splice(column + 1, 0, null);
  for (const cells of table.rows) cells.splice(column + 1, 0, "");
  return { row, column: column + 1 };
});

export const deleteTableColumn: TableCommand = tableEdit((table, { row, column }) => {
  if (columnCount(table) === 1) return undefined;
  table.alignments.splice(column, 1);
  for (const cells of table.rows) cells.splice(column, 1);
  return { row, column: Math.min(column, columnCount(table) - 1) };
});

/** Aligns the pipes and pads each cell to its column's width, keeping the cursor in its cell. */
export const formatTable: TableCommand = (doc, selection) => {
  const table = tableAt(doc, selection.from);
  if (!table) return undefined;
  const { position, offsetInContent } = cellAt(doc, table, selection.from);
  const { text, contentAt } = layout(table);
  const content = contentAt(position);
  const cursor = table.from + content.from + Math.min(offsetInContent, content.to - content.from);
  return { changes: replaceTable(doc, table, text), selection: { from: cursor, to: cursor } };
};

/** Reformats the table after `change` rearranges it, selecting the content of the cell it returns. */
function tableEdit(change: (table: Table, position: CellPosition) => CellPosition | undefined): TableCommand {
  return (doc, selection) => {
    const table = tableAt(doc, selection.from);
    if (!table) return undefined;
    const target = change(table, cellAt(doc, table, selection.from).position);
    if (!target) return undefined;
    const { text, contentAt } = layout(table);
    const content = contentAt(target);
    return {
      changes: replaceTable(doc, table, text),
      selection: { from: table.from + content.from, to: table.from + content.to },
    };
  };
}

function replaceTable(doc: string, table: Table, text: string): Edit["changes"] {
  return doc.slice(table.from, table.to) === text ? [] : [{ from: table.from, to: table.to, insert: text }];
}

function tableAt(doc: string, offset: number): Table | undefined {
  const node = findTableNode(doc, offset);
  if (!node) return undefined;
  const nodeStart = node.position?.start.offset ?? 0;
  const from = doc.lastIndexOf("\n", nodeStart - 1) + 1;
  const lineEnd = doc.indexOf("\n", node.position?.end.offset ?? 0);
  const to = lineEnd === -1 ? doc.length : lineEnd;
  if (offset < from || offset > to) return undefined;
  const prefix = doc.slice(from, nodeStart);
  const lines = rowLines(doc, from, to, prefix);
  const alignments = splitRow(lines[1]).map((span) => alignmentOf(lines[1].slice(span.start, span.end).trim()));
  const rows = [lines[0], ...lines.slice(2)].map((line) => splitRow(line).map((span) => cellText(line, span)));
  const columns = Math.max(alignments.length, ...rows.map((cells) => cells.length));
  return {
    from,
    to,
    prefix,
    alignments: padded(alignments, columns, null),
    rows: rows.map((cells) => padded(cells, columns, "")),
  };
}

function findTableNode(doc: string, offset: number): TableNode | undefined {
  let found: TableNode | undefined;
  const visit = (node: { type: string; children?: unknown[]; position?: TableNode["position"] }) => {
    if (node.type === "table") {
      const lineStart = doc.lastIndexOf("\n", (node.position?.start.offset ?? 0) - 1) + 1;
      const lineEnd = doc.indexOf("\n", node.position?.end.offset ?? 0);
      if (lineStart <= offset && (lineEnd === -1 || offset <= lineEnd)) found = node as TableNode;
    }
    node.children?.forEach((child) => visit(child as typeof node));
  };
  visit(parseMarkdown(doc));
  return found;
}

function rowLines(doc: string, from: number, to: number, prefix: string): string[] {
  return doc
    .slice(from, to)
    .split("\n")
    .map((line) => (line.startsWith(prefix) ? line.slice(prefix.length) : line));
}

function cellAt(doc: string, table: Table, offset: number): { position: CellPosition; offsetInContent: number } {
  const lineIndex = doc.slice(table.from, offset).split("\n").length - 1;
  const lineStart = doc.lastIndexOf("\n", offset - 1) + 1;
  const lineEnd = doc.indexOf("\n", offset);
  const fullLine = doc.slice(lineStart, lineEnd === -1 ? doc.length : lineEnd);
  const prefixLength = fullLine.startsWith(table.prefix) ? table.prefix.length : 0;
  const line = fullLine.slice(prefixLength);
  const inLine = offset - lineStart - prefixLength;
  const spans = splitRow(line);
  const index = spans.findIndex((span) => inLine <= span.end);
  const column = Math.min(index === -1 ? spans.length - 1 : index, columnCount(table) - 1);
  const span = spans[column];
  const contentStart = span ? span.start + leadingSpaces(line.slice(span.start, span.end)) : 0;
  return {
    position: { row: Math.max(0, lineIndex - 1), column: Math.max(0, column) },
    offsetInContent: Math.max(0, inLine - contentStart),
  };
}

/** The stretches between unescaped pipes, leaving out the optional leading and trailing pipes. */
function splitRow(line: string): CellSpan[] {
  const pipes: number[] = [];
  for (let i = 0; i < line.length; i++) {
    if (line[i] === "\\") i++;
    else if (line[i] === "|") pipes.push(i);
  }
  const contentStart = leadingSpaces(line);
  const contentEnd = line.trimEnd().length;
  let start = pipes[0] === contentStart ? (pipes.shift() as number) + 1 : 0;
  const hasTrailingPipe = pipes.length > 0 && pipes[pipes.length - 1] === contentEnd - 1;
  const spans: CellSpan[] = [];
  for (const pipe of pipes) {
    spans.push({ start, end: pipe });
    start = pipe + 1;
  }
  if (!hasTrailingPipe) spans.push({ start, end: line.length });
  return spans;
}

function leadingSpaces(text: string): number {
  return text.length - text.trimStart().length;
}

function cellText(line: string, span: CellSpan): string {
  return line.slice(span.start, span.end).trim();
}

function alignmentOf(delimiter: string): Alignment {
  const left = delimiter.startsWith(":");
  const right = delimiter.endsWith(":");
  return left && right ? "center" : left ? "left" : right ? "right" : null;
}

function padded<T>(items: T[], length: number, filler: T): T[] {
  return [...items, ...Array<T>(Math.max(0, length - items.length)).fill(filler)];
}

function columnCount(table: Table): number {
  return table.alignments.length;
}

function emptyRow(table: Table): string[] {
  return Array<string>(columnCount(table)).fill("");
}

const minimumWidth = 3;

/** The table's text, and where each cell's content falls in it. */
function layout(table: Table): { text: string; contentAt(position: CellPosition): { from: number; to: number } } {
  const widths = table.alignments.map((_, column) =>
    Math.max(minimumWidth, ...table.rows.map((cells) => cells[column].length)),
  );
  const contentStarts: number[][] = [];
  const lines: string[] = [];
  let offset = 0;
  const addLine = (cells: string[], cellStarts?: number[]) => {
    let line = table.prefix + "|";
    cells.forEach((cell, column) => {
      const padding = widths[column] - cell.length;
      const before =
        table.alignments[column] === "right"
          ? padding
          : table.alignments[column] === "center"
            ? Math.floor(padding / 2)
            : 0;
      line += " " + " ".repeat(before);
      cellStarts?.push(offset + line.length);
      line += cell + " ".repeat(padding - before) + " |";
    });
    lines.push(line);
    offset += line.length + 1;
  };
  const [header, ...body] = table.rows;
  for (const [index, cells] of [header, undefined, ...body].entries()) {
    if (cells === undefined) {
      addLine(table.alignments.map((alignment, column) => delimiter(alignment, widths[column])));
    } else {
      const cellStarts: number[] = [];
      addLine(cells, cellStarts);
      contentStarts[index === 0 ? 0 : index - 1] = cellStarts;
    }
  }
  return {
    text: lines.join("\n"),
    contentAt: ({ row, column }) => {
      const from = contentStarts[row][column];
      return { from, to: from + table.rows[row][column].length };
    },
  };
}

function delimiter(alignment: Alignment, width: number): string {
  const left = alignment === "left" || alignment === "center" ? ":" : "-";
  const right = alignment === "right" || alignment === "center" ? ":" : "-";
  return left + "-".repeat(width - 2) + right;
}
