import type { Nodes } from "mdast";
import { parseMarkdown } from "./parse.ts";

/** Ids (matching the command ids) of the formats in effect at the source offset. */
export function activeFormats(doc: string, offset: number): Set<string> {
  const formats = new Set<string>();
  visit(parseMarkdown(doc), offset, formats);
  return formats;
}

function visit(node: Nodes, offset: number, formats: Set<string>): void {
  const start = node.position?.start.offset;
  const end = node.position?.end.offset;
  if (start === undefined || end === undefined) return descend(node, offset, formats);
  const inline = ["strong", "emphasis", "delete", "link"].includes(node.type);
  if (inline ? offset <= start || offset >= end : offset < start || offset > end) return;
  const format = formatOf(node);
  if (format) formats.add(format);
  if (node.type === "listItem" && node.checked !== null && node.checked !== undefined) formats.add("taskList");
  descend(node, offset, formats);
}

function descend(node: Nodes, offset: number, formats: Set<string>): void {
  if ("children" in node) for (const child of node.children) visit(child as Nodes, offset, formats);
}

function formatOf(node: Nodes): string | undefined {
  switch (node.type) {
    case "strong":
      return "bold";
    case "emphasis":
      return "italic";
    case "delete":
      return "strikethrough";
    case "link":
      return "link";
    case "heading":
      return `heading${node.depth}`;
    case "list":
      return node.ordered ? "numberedList" : "bulletList";
    case "blockquote":
      return "blockquote";
    case "code":
      return "codeBlock";
    case "table":
      return "table";
  }
}
