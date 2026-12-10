import type { Selection } from "./commands.ts";

/** `|` marks a cursor; `{` and `}` mark a selection. */
export function parseCursor(marked: string): { doc: string; selection: Selection } {
  const cursor = marked.indexOf("|");
  if (cursor !== -1) {
    return { doc: marked.slice(0, cursor) + marked.slice(cursor + 1), selection: { from: cursor, to: cursor } };
  }
  const from = marked.indexOf("{");
  const to = marked.indexOf("}") - 1;
  if (from === -1 || to < from) throw new Error(`No cursor or selection in: ${marked}`);
  return { doc: marked.replace("{", "").replace("}", ""), selection: { from, to } };
}

export function showCursor(doc: string, { from, to }: Selection): string {
  if (from === to) return doc.slice(0, from) + "|" + doc.slice(from);
  return doc.slice(0, from) + "{" + doc.slice(from, to) + "}" + doc.slice(to);
}
