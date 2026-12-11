import type { Command } from "./commands.ts";

const aiPrefix = /^(hey\s+)?a\.?\s?i\b[\s,.:!-]*/i;
const nonSpeech = /\[[^\]]*\]|\([^)]*\)/g;

/**
 * Inserts dictated text. Speech that starts with "AI" becomes an `@ai` line after the cursor's line,
 * leaving the cursor where it was so the instruction is sent; anything else replaces the selection.
 */
export function insertTranscript(transcript: string): Command {
  return (doc, { from, to }) => {
    const text = transcript.replace(nonSpeech, "").replace(/\s+/g, " ").trim();
    if (!text) return { changes: [], selection: { from, to } };
    if (aiPrefix.test(text)) {
      const lineEnd = doc.indexOf("\n", to) < 0 ? doc.length : doc.indexOf("\n", to);
      return {
        changes: [{ from: lineEnd, to: lineEnd, insert: `\n@ai ${text.replace(aiPrefix, "")}` }],
        selection: { from, to },
      };
    }
    const insert = from > 0 && !/\s/.test(doc[from - 1]) ? ` ${text}` : text;
    return { changes: [{ from, to, insert }], selection: { from: from + insert.length, to: from + insert.length } };
  };
}
