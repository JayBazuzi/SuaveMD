export interface AiInstruction {
  /** Zero-based line number. */
  line: number;
  /** The whole line, including `@ai`. */
  text: string;
}

/** Lines that contain an `@ai` instruction for an AI agent. */
export function aiInstructions(markdown: string): AiInstruction[] {
  return markdown
    .split("\n")
    .map((text, line) => ({ line, text }))
    .filter(({ text }) => /(^|\s)@ai\b/.test(text));
}
