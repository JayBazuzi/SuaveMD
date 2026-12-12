import { aiInstructions, type AiInstruction } from "../core/aiInstructions.ts";
import type { AppContext } from "./context.ts";
import type { FileBridge } from "./files.ts";

/** The connection to the AI bridge, exposed by the Electron preload script. */
interface SuaveBridge {
  sendDocument(markdown: string): void;
  sendInstruction(instruction: AiInstruction): void;
  onReplace(listener: (change: { oldText: string; newText: string }) => void): void;
  onUpdateReady(listener: (version: string) => void): void;
  files: FileBridge;
}

declare global {
  interface Window {
    suave?: SuaveBridge;
  }
}

/** Shares the document with an AI agent, and sends it each `@ai` line once the cursor leaves that line. */
export function setupAi({ view, onUpdate }: AppContext) {
  const bridge = window.suave;
  if (!bridge) return;
  let sent = new Set<string>();

  function sendInstructions() {
    const cursorLine = view.state.doc.lineAt(view.state.selection.main.head).number - 1;
    const instructions = aiInstructions(view.state.doc.toString());
    for (const instruction of instructions) {
      if (instruction.line !== cursorLine && !sent.has(instruction.text)) bridge!.sendInstruction(instruction);
    }
    sent = new Set(
      instructions
        .filter((instruction) => instruction.line !== cursorLine || sent.has(instruction.text))
        .map((instruction) => instruction.text),
    );
  }

  bridge.onReplace(({ oldText, newText }) => {
    const from = view.state.doc.toString().indexOf(oldText);
    if (from >= 0)
      view.dispatch({ changes: { from, to: from + oldText.length, insert: newText }, userEvent: "input.ai" });
  });

  onUpdate((update) => {
    if (update.docChanged) bridge.sendDocument(update.state.doc.toString());
    if (update.docChanged || update.selectionSet) sendInstructions();
  });
  bridge.sendDocument(view.state.doc.toString());
}
