import { fromMarkdown } from "mdast-util-from-markdown";
import type { Root } from "mdast";
import { gfm, type Flavor } from "./flavor.ts";

export function parseMarkdown(source: string, flavor: Flavor = gfm): Root {
  return fromMarkdown(source, { extensions: flavor.extensions, mdastExtensions: flavor.mdastExtensions });
}
