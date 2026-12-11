# TODO

## Deployment

1. Switch GitHub Pages to deploy from GitHub Actions (Settings → Pages → Source).
1. Push `main` so the Pages workflow publishes the web version.
1. Package the Electron app (installer and GitHub Releases).

## Features not built yet

1. Open, Save, Save As, New, and recent files.
1. Unsaved-changes marker, prompt on close, and autosave or recovery.
   The web version loses the document on reload.
1. Insert images, including drag-and-drop and pasting an image.
1. Print and export to HTML or PDF.
1. Inline code shortcut (Ctrl+E).
1. Clear formatting (Ctrl+\\).
1. Ctrl+B in a plain word bolds the whole word.
1. Move lines or blocks up and down (Alt+Up/Down).
1. Smart typing: auto-pairs, smart quotes, `--` to an em dash.
1. Commands and ribbon buttons for inserting GitHub alerts (`> [!NOTE]`).

## Known issues

1. Unbolding part of a bold span next to a space leaves invalid Markdown, e.g. `**a **b`.
1. Enter on a non-empty block quote line continues the quote.
1. Indenting the first item of a list does nothing.
1. Ordered lists are only renumbered when indenting.
1. In the preview, a character outside the Basic Multilingual Plane (e.g. some emoji) takes two arrow presses.
1. Triple-click in a paragraph with hard line breaks selects only one line.
1. In thumbnail view, the first click on the thumbnail only swaps panes; a second click places the cursor.
1. With the cursor at the very end of the document, auto-format adds the final newline after the cursor.

## Not verified

1. Synchronized scrolling when dragging a scrollbar (only the mouse wheel was tested).
1. The spelling suggestions context menu in Electron.
1. IME input in the preview.

## Testing

1. Turn the ad hoc Electron scripts in `.ignore/` into committed end-to-end tests that run in CI.
