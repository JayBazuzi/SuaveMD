import { Annotation, Transaction } from "@codemirror/state";
import type { AppContext } from "./context.ts";

const isFormatting = Annotation.define<boolean>();

/** Reformats the Markdown source: immediately after edits in the preview, and when focus moves from the source to the preview. */
export function setupAutoFormat(context: AppContext): void {
  const { view } = context;

  async function format() {
    const { doc, selection } = view.state;
    const { formatMarkdown } = await import("../core/format.ts");
    const result = await formatMarkdown(doc.toString(), selection.main);
    if (!result || view.state.doc !== doc) return;
    view.dispatch({
      changes: result.changes,
      annotations: [isFormatting.of(true), Transaction.addToHistory.of(false)],
    });
  }

  context.onUpdate((update) => {
    const typedInPreview = context.activePane() === "preview";
    const formatting = update.transactions.some((tr) => tr.annotation(isFormatting));
    if (update.docChanged && typedInPreview && !formatting) void format();
  });
  context.onActivePaneChange((pane) => {
    if (pane === "preview") void format();
  });
}
