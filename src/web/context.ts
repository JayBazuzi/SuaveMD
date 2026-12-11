import type { Compartment } from "@codemirror/state";
import type { EditorView, ViewUpdate } from "@codemirror/view";
import type { Command } from "../core/commands.ts";
import type { Preview } from "./preview.ts";

export type Pane = "source" | "preview";

/** Everything a feature module needs from the app. Created in main.ts and passed to each setup function. */
export interface AppContext {
  view: EditorView;
  preview: Preview;
  /** The <main> element holding both panes. */
  main: HTMLElement;
  sourcePane: HTMLElement;
  previewPane: HTMLElement;
  /** The scrolling element inside the preview pane. */
  previewElement: HTMLElement;
  /** Reconfigure with a CodeMirror theme extension, e.g. for dark mode. */
  sourceTheme: Compartment;
  activePane(): Pane;
  focusPane(pane: Pane): void;
  onUpdate(listener: (update: ViewUpdate) => void): void;
  onActivePaneChange(listener: (pane: Pane) => void): void;
  /** Applies a pure core Command to the editor's main selection. */
  runCoreCommand(command: Command): boolean;
}
