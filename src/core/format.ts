import diff from "fast-diff";
import type { Heading, Nodes } from "mdast";
import type { Change } from "./commands.ts";
import { parseMarkdown } from "./parse.ts";

/** Stands in for text the user is about to type, so Prettier keeps the whitespace before it. Prettier counts it as zero width. */
const placeholder = String.fromCharCode(1);

/**
 * Reformats the document with Prettier without disturbing the text being typed at the cursor:
 * - After whitespace, or on an empty line, a placeholder at the cursor keeps that whitespace or line.
 * - Changes to an empty markup pair around the cursor, like the `**|**` that Ctrl+B inserts, are dropped.
 * Tables are aligned as a whole, including the cell with the cursor, whose padding goes after the cursor.
 */
export async function formatMarkdown(
  doc: string,
  selection: { anchor: number; head: number },
): Promise<{ changes: Change[] } | undefined> {
  if (doc.includes(placeholder)) return undefined;
  const cursor = selection.head;
  const usePlaceholder = needsPlaceholder(doc, cursor);
  const marked = usePlaceholder ? doc.slice(0, cursor) + placeholder + doc.slice(cursor) : doc;
  const formatted = await prettierFormat(atxHeadings(marked));
  const untouchable = protectedRange(marked, cursor, usePlaceholder ? 1 : 0);
  const toOriginal = (pos: number) => (usePlaceholder && pos > cursor ? pos - 1 : pos);
  const changes = hunks(marked, formatted)
    .filter((hunk) => !overlaps(hunk, untouchable) && !hunk.insert.includes(placeholder))
    .map(({ from, to, insert }) => ({ from: toOriginal(from), to: toOriginal(to), insert }));
  return changes.length ? { changes } : undefined;
}

async function prettierFormat(markdown: string): Promise<string> {
  const [prettier, markdownPlugin] = await Promise.all([
    import("prettier/standalone"),
    import("prettier/plugins/markdown"),
  ]);
  return prettier.format(markdown, { parser: "markdown", plugins: [markdownPlugin], proseWrap: "preserve" });
}

function needsPlaceholder(doc: string, cursor: number): boolean {
  const lineStart = doc.lastIndexOf("\n", cursor - 1) + 1;
  const lineEnd = doc.indexOf("\n", cursor) === -1 ? doc.length : doc.indexOf("\n", cursor);
  const before = doc.slice(lineStart, cursor);
  if (lineStart === lineEnd) return true;
  return /[ \t]$/.test(before) && before.trim() !== "";
}

function protectedRange(text: string, cursor: number, placeholderLength: number): { from: number; to: number } {
  const isMarkup = (ch: string | undefined) => ch !== undefined && "*_~`[]()".includes(ch);
  let from = cursor;
  let to = cursor + placeholderLength;
  while (isMarkup(text[from - 1])) from--;
  while (isMarkup(text[to])) to++;
  const isEmptyPair = from < cursor && to > cursor + placeholderLength;
  return isEmptyPair ? { from, to } : { from: cursor, to: cursor + placeholderLength };
}

function overlaps(hunk: Change, range: { from: number; to: number }): boolean {
  if (hunk.from === hunk.to) return range.from < hunk.from && hunk.from < range.to;
  return hunk.from < range.to && range.from < hunk.to;
}

function hunks(before: string, after: string): Change[] {
  const result: Change[] = [];
  let pos = 0;
  let current: Change | undefined;
  for (const [op, text] of diff(before, after)) {
    if (op === diff.EQUAL) {
      current = undefined;
      pos += text.length;
      continue;
    }
    if (!current) result.push((current = { from: pos, to: pos, insert: "" }));
    if (op === diff.DELETE) {
      pos += text.length;
      current.to = pos;
    } else {
      current.insert += text;
    }
  }
  return result;
}

/** Prettier keeps setext headings (`Title\n=====`); this rewrites single-line ones as ATX (`# Title`). */
function atxHeadings(markdown: string): string {
  const replacements: Change[] = [];
  visit(parseMarkdown(markdown), (heading) => {
    const from = heading.position!.start.offset!;
    const to = heading.position!.end.offset!;
    const lines = markdown.slice(from, to).split("\n");
    if (lines.length !== 2) return;
    replacements.push({ from, to, insert: "#".repeat(heading.depth) + " " + lines[0].trim() });
  });
  return replacements.reduceRight(
    (text, { from, to, insert }) => text.slice(0, from) + insert + text.slice(to),
    markdown,
  );
}

function visit(node: Nodes, onHeading: (heading: Heading) => void): void {
  if (node.type === "heading") onHeading(node);
  if ("children" in node) for (const child of node.children) visit(child, onHeading);
}
