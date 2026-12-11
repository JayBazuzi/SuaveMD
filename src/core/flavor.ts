import type { Options } from "mdast-util-from-markdown";
import { gfm as gfmSyntax } from "micromark-extension-gfm";
import { gfmFromMarkdown } from "mdast-util-gfm";

export interface Flavor extends Pick<Options, "extensions" | "mdastExtensions"> {
  name: string;
}

export const commonMark: Flavor = {
  name: "CommonMark",
  extensions: [],
  mdastExtensions: [],
};

export const gfm: Flavor = {
  name: "GitHub Flavored Markdown",
  extensions: [gfmSyntax()],
  mdastExtensions: [gfmFromMarkdown()],
};
