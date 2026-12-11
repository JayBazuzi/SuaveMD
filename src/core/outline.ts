import type { Nodes, Root } from "mdast";
import { parseMarkdown } from "./parse.ts";

export interface Heading {
  depth: number;
  text: string;
  /** Source offset of the heading's first character. */
  offset: number;
}

export function headings(doc: string): Heading[] {
  const found: Heading[] = [];
  for (const node of parseMarkdown(doc).children) {
    if (node.type === "heading") {
      found.push({ depth: node.depth, text: plainText(node), offset: node.position!.start.offset! });
    }
  }
  return found;
}

/** The index of the last heading starting at or before the offset, or -1 before the first heading. */
export function currentHeading(list: readonly Heading[], offset: number): number {
  return list.findLastIndex((heading) => heading.offset <= offset);
}

function plainText(node: Nodes | Root): string {
  if ("value" in node) return node.type === "text" || node.type === "inlineCode" ? node.value : "";
  return "children" in node ? node.children.map(plainText).join("") : "";
}
