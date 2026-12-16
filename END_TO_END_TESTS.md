# End-to-end tests

A plan for turning the ad hoc Electron scripts in `.ignore/` into committed end-to-end tests that run in CI.
The first scenario, panes and focus, is built: `e2e/panes.test.ts`, run by `npm run test:e2e` from `./build-and-test`.

## Where we are

Every manual check so far was an Electron script in `.ignore/` that drove the app with `webContents.sendInputEvent`, printed state, and saved screenshots.
None of them assert anything: a person (or Claude) read the logs and looked at the pictures.
So automating them means writing down what "right" is, not just running them.

Some scripts are out of date.
`chrome-e2e.mjs` clicks `#menubar` and `#toolbar`, which the ribbon replaced.
Several load a private build (`.ignore/ribbon-dist`, `tables-dist`, `formatter-dist`, `interactions-dist`, `chrome-dist`) rather than `dist/`.

## Approach

1. Use Vitest with the `playwright` library, and launch the real Electron app with `_electron.launch` (`e2e/app.ts`).
   Playwright Test has no inline text snapshots, so Vitest runs these tests too.
   The app loads the web build, so one target covers both the shared web code and the Electron-only features (files, AI bridge).
1. Assert with approvals, following the repo's conventions: inline snapshots of the document in `|` and `{…}` cursor notation (`src/core/cursorNotation.ts`), plus a small state object.
1. Keep screenshots as CI artifacts for people to look at, not as pass/fail checks.
   Fonts render differently on Windows and Linux, so pixel comparisons would fail for no reason.
1. Run the tests from `./build-and-test` so there is still one entry point, and in both CI jobs (`ubuntu-slim` and `windows-latest`).

### State to snapshot

One helper returns what most tests need to see:

- `doc`: the Markdown with the cursor and selection marked.
- `title`: `document.title` (shows the file name and the `•` unsaved marker).
- `activePane`: the id of `.pane.active`.
- `focus`: whether the source editor or the preview's hidden input has focus.
- `layout` and `first`: `main`'s `data-layout` and `data-first`.
- `ribbonOn`: the `data-command` of each `.ribbon-button.on`, and the `data-style` of `.style-tile.current`.
- `tableTab`: whether the contextual Table tab is showing.
- `status`: the status bar text.
- `theme` and `zoom`: `data-theme` on `<html>` and the `--zoom` property.

Read the document from CodeMirror's state, not from `.cm-line` text.
The line elements only cover what's rendered, and `innerText` adds blank lines.
Expose the `EditorView` to tests, for example as `window.__suave` when the app runs under test.

### Changes to the app for testing

1. A temporary user-data folder per test, so tests don't read or overwrite the real saved document in local storage.
   Pass `--user-data-dir` or set it from an environment variable in `electron/main.js`.
1. A configurable AI bridge port (`aiBridgePort` in `electron/aiBridge.js`, now fixed at 7465), so tests don't collide with a running copy of the app, and so the AI tests can find the bridge.
1. Stub the native Save and Open dialogs from the test through `electronApp.evaluate`, replacing `dialog.showSaveDialog` and `dialog.showOpenDialog` in the main process.
   `.ignore/files-e2e.mjs` does this already.
1. A way to start with a known document instead of the sample, for example by seeding local storage (`suavemd.document`) before load, or opening a fixture file.

### Input

Use Playwright's keyboard and mouse rather than `sendInputEvent`.
Double-tapping Ctrl needs two bare Control presses in quick succession (`src/web/doubleTap.ts`).
Clicks in the preview must land on rendered text: find the `[data-run]` span and click a point inside a character, as the old scripts do with a `Range`.

### CI

1. On Linux, Electron needs a display: run under `xvfb-run`.
   Check that `ubuntu-slim` has it, or move the job to `ubuntu-latest`.
1. Playwright's Electron support doesn't need Playwright's browsers, so don't run `playwright install`.
1. Upload screenshots and Playwright traces when a test fails.
1. Expect roughly a minute added to `./build-and-test`.

### Problems seen while testing by hand

1. `webContents.capturePage()` failed with "Current display surface not available for capture" and once with `UnknownVizError` when the window wasn't visible.
   Rendering offscreen (`webPreferences: { offscreen: true }`) and taking the image from the `paint` event worked; see `.ignore/shot.mjs`.
1. Autosave fired about 1.5 to 2 seconds after the last keystroke, not exactly the 1 second in `autosaveDelay`.
   Wait for the file to change instead of sleeping a fixed time.
1. The first `npx electron` run downloads the Electron binary, which is slow.

## Scenarios

Each scenario lists the old script it comes from, the steps, and what to check.
Start each test from a fresh user-data folder and a known document.

### Panes and focus (`e2e2.mjs`, `e2e3.mjs`, `chrome-e2e.mjs`)

1. The source pane is active and focused at start.
1. Double-tapping Ctrl moves focus to the preview, and again back to the source.
1. Clicking the preview makes it active.
1. After switching back and forth, arrow keys and typing in the source still go to the right place (`e2e3`: Down, Down, type `A`, toggle twice, Down, Down, type `B`).
1. The inactive pane is shaded and shows a grey cursor (screenshot only).

### Editing in the preview (`e2e.mjs`, `e2e2.mjs`, `final-e2e.mjs`)

1. Clicking inside a rendered word puts the cursor at that character in the source: click between `Ctr` and `l+B` in the bold `Ctrl+B` and type `X`; the `X` lands inside the `**…**`.
1. Ctrl+B then typing `Y` inserts `**Y**`.
1. Typing in a heading edits the heading text, not its `#` markup.
1. Down moves by rendered line; typing after it lands on the next rendered line.
1. Backspace removes the visible character, not hidden markup.
1. Home, then Shift+Right three times, then Ctrl+B bolds those three visible characters.
1. Ctrl+2 makes the line a level-2 heading; Ctrl+Z undoes it.
1. At the end of the `quotes, too.` paragraph, Enter and typing `New para ` then Ctrl+I, `it`, Ctrl+I, ` after` gives `New para _it_ after`.
1. Clicking an unticked task checkbox ticks it (`- [ ]` becomes `- [x]`).
1. The preview caret is drawn where the source cursor is (check its position against the character's rect).

### Mouse in the preview (`interactions-e2e.mjs`)

1. Double-click selects a word; triple-click selects the block's text.
1. Dragging extends the selection; Shift+click extends from the anchor.
1. Ctrl+click on a link opens it externally (stub `window.open` or `shell.openExternal`); a plain click places the cursor and opens nothing.

### Clipboard (`interactions-e2e.mjs`)

1. Pasting a URL in the preview over a selection makes a link: `[end](https://paste.example/x)`.
1. Pasting a URL in the source over a selection does the same.
1. Copy and cut in the preview copy the Markdown source of the selection.

### Auto-format (`formatter-e2e.mjs`)

1. Typing in the source never reformats: type a setext heading, a ragged table, and a `*` list, and the text stays as typed.
1. Moving focus to the preview formats it with Prettier: `Title\n===` becomes `# Title`, the table's columns are padded, and `*` bullets become `-`.
1. An edit in the preview formats right after it, except the whitespace and empty markup at the cursor: typing `yzw`, then a space, then `q` in a table cell keeps the space while typing.
1. Ctrl+B in the preview inserts `**|**` and formatting leaves the empty markup alone; typing `k` fills it.
1. Ctrl+Z after a formatted edit gives a sensible result (decide and record what that is).

### Tables (`tables-e2e.mjs`)

1. Ctrl+Alt+T at the end of the document inserts a table.
1. Tab moves to the next cell and adds a row at the end; Shift+Tab moves back.
   Typing `Name`, Tab, `Age`, Tab, `City`, Tab, `Ann`, Tab, `30`, Tab, `Oslo`, Shift+Tab, Shift+Tab, `!` gives a table with `Ann!` in the first cell of the second row.
1. Clicking a header cell in the preview and typing `Z` edits that cell.
1. Tab in the preview moves to the next cell.
1. With the cursor in a table, the Table tab appears; Insert Below adds a row and Insert Right adds a column; Delete Row and Delete Column remove them.
1. The Insert tab's table picker inserts a table of the size hovered (for example the 20th cell is 4 columns by 3 rows).

### Ribbon (`ribbon-e2e.mjs`)

1. The Styles gallery highlights the style at the cursor (Heading 2 on `## Formatting`, Normal in a paragraph).
1. Clicking a style tile applies it; Ctrl+Z undoes it.
1. Bold, italic, strikethrough, and list buttons light up when the cursor is in that format.
1. Increase and Decrease indent are disabled outside a list.
1. Each button's tooltip shows its label and shortcut from the command registry.
1. Double-clicking a tab collapses the ribbon and saves that in `suavemd.ribbonCollapsed`; clicking a tab while collapsed shows it as a dropdown ("peek"); clicking elsewhere or Escape closes it.

### Find and replace (`interactions-e2e.mjs`)

1. Ctrl+F opens the search panel in the source with focus in the search field, from either pane.
1. Typing a query highlights each match in the preview (`.preview-search-match`).
1. Ctrl+H opens it with focus in the replace field.

### Synchronized scrolling (`interactions-e2e.mjs`)

1. With a long document, scrolling the source with the mouse wheel scrolls the preview so the same paragraph is at the top.
1. Scrolling the preview scrolls the source the same way.
1. Dragging a scrollbar does the same (never tested; it's in `TODO.md` under "Not verified").

### Layout and view (`chrome-e2e.mjs`, `final-e2e.mjs`, `ribbon-e2e.mjs`)

1. Ctrl+\\ switches to thumbnail view: the focused pane fills the window, the other is a small live thumbnail.
1. In thumbnail view, double-tapping Ctrl swaps which pane is big and focuses it.
1. Clicking the thumbnail swaps panes (a known issue says a second click is needed to place the cursor).
1. The outline (Ctrl+Shift+O or View, Outline) lists the headings and highlights the current one; clicking an item moves there.
1. Zoom: Ctrl+= and Ctrl+- change `--zoom`; the status bar slider follows a drag (left half zooms out, right half zooms in); clicking the percentage resets to 100%.
1. Dark theme toggles `data-theme` and is remembered after a reload (`dark.mjs`).
1. Reading Width narrows the preview's text column.
1. Ctrl+/ opens the cheat sheet, grouped as File, Format, Paragraph, Insert, Table, Edit, View; Escape closes it.

### Status bar (`ribbon-e2e.mjs`)

1. Shows the word and character counts of the rendered text.
1. With a selection, shows "N of M words".
1. Shows which pane is active.

### Files and autosave (`files-e2e.mjs`)

1. A fresh start shows the sample, titled `Untitled.md - SuaveMD`, not marked unsaved.
1. Typing marks it unsaved: `• Untitled.md - SuaveMD`.
1. Ctrl+Shift+S on an untitled document shows Save As; after saving, the title is the file name and the file holds the text.
1. Typing in a document with a file autosaves it about a second after typing stops, and clears the `•`.
1. Reloading right after typing writes the pending edit before the page unloads, and the reloaded window reopens the same file.
1. If the file changed on disk, reopening shows the file's text.
1. Ctrl+N gives an empty untitled document; on an unsaved untitled document it asks first (stub `confirm`, check both answers).
1. Ctrl+O opens a file; Ctrl+Z right after opening does not bring back the previous document.
1. If saving fails (for example a read-only file), the status bar says so.
1. The File tab's buttons run the same commands.

### AI instructions (Electron only, never tested end to end)

1. Writing an `@ai` line and moving the cursor off it sends the instruction once to `GET /events` on the AI bridge.
1. `GET /document` returns the current Markdown.
1. `POST /replace` with `{oldText, newText}` changes the document; it answers 409 when `oldText` is missing or appears twice.
1. The bridge refuses requests with an `Origin` header or a non-local `Host`.

### Dictation (partly)

1. Clicking Dictate on the Insert tab turns it on and shows "Listening…"; clicking again stops it.
1. Whisper itself needs the speech model download and a microphone, so leave it manual.
   `insertTranscript` is already unit tested in `src/core/voice.test.ts`.

## Left manual

1. Real speech through the microphone.
1. The spelling suggestions context menu (`TODO.md`, "Not verified").
1. IME input in the preview (`TODO.md`, "Not verified").
1. The real native Save and Open dialogs.
1. The web version's file picker and download fallback.
1. Whether things look right: review the screenshot artifacts.

## Order of work

1. Add Playwright, the launch helper, the state snapshot helper, and the test-only app changes, with one test: the panes and focus scenario.
1. Wire it into `./build-and-test` and CI on both operating systems, and get it green.
1. Port the scenarios above, one area per commit, starting with files and autosave and editing in the preview (the most valuable).
1. Delete the old scripts from `.ignore/` as each is replaced.
1. Remove the item from `TODO.md` and describe the tests in `AGENTS.md` under "Building and testing".
