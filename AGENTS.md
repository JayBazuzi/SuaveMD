# AGENTS.md

SuaveMD is a Markdown editor with the Markdown source and a live WYSIWYG preview side by side.
It runs on the web and in Electron.

## Design

- The Markdown text is the only document.
  The preview is a render of it, redrawn on every change.
- There is one cursor and selection, in the source; the preview draws them where they fall in the rendered text.
- One pane has focus at a time, shown by its blue title bar and border; the other is shaded with a grey cursor.
  Click a pane or double-tap Ctrl to switch.
- With the preview focused, keys follow the rendered layout: Up/Down by rendered line, Left/Right step over hidden markup, Backspace/Delete remove visible characters.
  Typing still edits the Markdown.
- Formatting keys insert Markdown syntax in either pane (Ctrl+B inserts `**|**` or wraps the selection).
  Every command is registered in the command registry with an id, label, menu group, and optional key; the toolbar, menus, cheat sheet (Ctrl+/), and both panes' key handling all use it.
- The source is auto-formatted with Prettier: right after each edit made in the preview, and when focus moves from the source to the preview, never while typing in the source.
  Formatting never touches the whitespace or empty markup right at the cursor.
- New, Open, and Save As use native dialogs in Electron and the File System Access API on the web (downloading where it's missing).
  There is no Save command: once the document has a file, edits are saved to it a second after typing stops, and changes to the file on disk are loaded within a tenth of a second (with unsaved edits, it asks whether to reload or overwrite); the document is also kept in local storage, so a reload or restart brings it back.
- Layouts: side by side, or thumbnail (the focused pane fills the window; the other is a small live thumbnail).
- An `@ai` line is an instruction to an AI agent, sent once the cursor leaves the line (Electron only).
  Claude Code connects through the `suavemd` MCP server (`.mcp.json`), started with `claude --dangerously-load-development-channels server:suavemd`; it hears each instruction as a channel event and edits the document with `get_document` and `replace_text`.
- The flavor is GitHub Flavored Markdown (tables, task lists, strikethrough, autolinks, footnotes); `Flavor` objects keep CommonMark available.

## Layout

- `src/core/`: no UI, fully unit tested.
  - `render.ts`: Markdown to HTML; each piece of rendered text is a "run" that knows its source range.
  - `runs.ts`: maps between rendered-text positions and source positions.
  - `commands.ts`: editing commands like bold, headings, and lists, as pure functions.
  - `navigation.ts`: moving and deleting by rendered character, for the focused preview.
- `src/core/` also has `blocks.ts`, `links.ts`, `tables.ts` (more commands), `format.ts` (Prettier auto-format), `outline.ts`, `activeFormats.ts`, `textStats.ts`.
- `src/web/`: `main.ts` creates the panes and an `AppContext` (`context.ts`) and calls each feature's `setup…` function.
  `commandRegistry.ts` holds the commands; `commands.ts`, `tableCommands.ts`, and `editCommands.ts` register them.
  Other features each have their own module: ribbon (Word-style, with `icons.ts`), cheat sheet, outline, status bar, layout, auto-format, sync scroll.
- The preview is styled after GitHub's Markdown rendering (`preview-content.css`), including GitHub alerts (`> [!NOTE]`).
- `.github/workflows/pages.yml` deploys the web build to GitHub Pages on every push to `main`.
- `.github/workflows/release.yml` packages the desktop app (`electron-builder.yml`) for Windows, macOS, and Linux on every push to `main` and publishes it as a GitHub prerelease; `electron-updater` updates installed copies from there, checking at startup and every 4 hours, and the status bar says when an update has downloaded.
- `electron/`: the desktop shell, loading the web build.
  `files.js` opens and saves files.
  `aiBridge.js` serves the document and `@ai` instructions on `127.0.0.1:7465`; `preload.cjs` connects it to `src/web/ai.ts`.
- `mcp/suavemd.js`: the stdio MCP server Claude Code launches; it talks to the AI bridge.

## Building and testing

- `./build-and-test`: install, check formatting, type-check, build, and test.
- `./tidy`: format the code.
- `./run [file.md]`: build and launch the Electron app, opening the file if given.
- `./run-web`: serve the web version.
- `./package`: build the desktop installers into `release/`.

## Conventions

- Tests use Vitest inline snapshots as approvals, and `|` and `{…}` to show the cursor and selection.
- Commit messages use Arlo's Commit Notation.

## Working rules

1. **Think before coding.**
   State assumptions.
   If a request is ambiguous or unclear, ask instead of guessing.
   Say when a simpler approach exists.
1. **Simplicity first.**
   Write the minimum code that solves the problem.
   No speculative features, abstractions, or configurability.
1. **Surgical changes.**
   Touch only what the request requires.
   Match the existing style.
   Remove only what your change made unused; mention other dead code without deleting it.
1. **Goal-driven execution.**
   Turn the task into a verifiable goal, such as a failing test to make pass, and loop until it is verified.
