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
- Formatting keys insert Markdown syntax in either pane: Ctrl+B inserts `**|**` or wraps the selection, Ctrl+I italic, Ctrl+1–6 headings, Ctrl+0 plain text, Ctrl+Shift+8 bullets, Ctrl+Shift+7 numbers.
- The flavor (CommonMark for now) is a `Flavor` object of parser extensions, so other flavors can be added later.

## Layout

- `src/core/`: no UI, fully unit tested.
  - `render.ts`: Markdown to HTML; each piece of rendered text is a "run" that knows its source range.
  - `runs.ts`: maps between rendered-text positions and source positions.
  - `commands.ts`: editing commands like bold, headings, and lists, as pure functions.
  - `navigation.ts`: moving and deleting by rendered character, for the focused preview.
- `src/web/`: the two panes (CodeMirror 6 for the source, plus the preview), focus switching, and preview keyboard handling.
- `electron/`: the desktop shell, loading the web build.

## Building and testing

- `./build-and-test`: install, check formatting, type-check, build, and test.
- `./tidy`: format the code.
- `./run`: build and launch the Electron app.
- `./run-web`: serve the web version.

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
