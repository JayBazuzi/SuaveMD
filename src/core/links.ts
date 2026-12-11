import type { Command } from "./commands.ts";

export function isUrl(text: string): boolean {
  return /^(https?:\/\/|mailto:)\S+$/i.test(text);
}

/** Wraps the selection as a link; with no URL the selection moves to the URL part. */
export function insertLink(url?: string): Command {
  return (doc, { from, to }) => {
    const text = doc.slice(from, to);
    const insert = `[${text}](${url ?? ""})`;
    const edit = (position: number) => ({
      changes: [{ from, to, insert }],
      selection: { from: position, to: position },
    });
    if (url !== undefined) return edit(from + insert.length);
    return edit(from + (text === "" ? 1 : text.length + 3));
  };
}

/** Links the selection to the URL; with no selection, inserts the URL as text. */
export function linkSelection(url: string): Command {
  return (doc, selection) => {
    if (selection.from !== selection.to) return insertLink(url)(doc, selection);
    const end = selection.from + url.length;
    return { changes: [{ from: selection.from, to: selection.to, insert: url }], selection: { from: end, to: end } };
  };
}
