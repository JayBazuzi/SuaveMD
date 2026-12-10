import type { Options } from "mdast-util-from-markdown";

export interface Flavor extends Pick<Options, "extensions" | "mdastExtensions"> {
  name: string;
}

export const commonMark: Flavor = {
  name: "CommonMark",
  extensions: [],
  mdastExtensions: [],
};
