# SuaveMD

A Markdown editor with the source and a live WYSIWYG preview side by side.
Click anywhere in the preview to put the cursor there in the source.
Both panes are editable; double-tap Ctrl to switch between them.
Ctrl+B, Ctrl+I, Ctrl+1–6, and Ctrl+Shift+7/8 insert Markdown for bold, italic, headings, and lists.

## Installing

Download the installer for your platform from [Releases](https://github.com/JayBazuzi/SuaveMD/releases): `.exe` for Windows, `.dmg` for macOS, `.AppImage` for Linux.
The app updates itself after that.
Every push to `main` publishes a prerelease.

The builds aren't code-signed yet.
On Windows, choose **More info** > **Run anyway** at the SmartScreen warning.
On macOS, run `xattr -cr /Applications/SuaveMD.app` once after installing; it won't update itself until it's signed.

Or use the [web version](https://jaybazuzi.github.io/SuaveMD/).

## Getting started

1. Install Node (see `.nvmrc`).
1. Run `./build-and-test`.
1. Run `./run` for the desktop app, or `./run-web` for the web version.
