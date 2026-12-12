import type { EditorView } from "@codemirror/view";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { _electron, type ElectronApplication, type Page } from "playwright";
import { showCursor } from "../src/core/cursorNotation.ts";

export interface App {
  electron: ElectronApplication;
  page: Page;
  close(): Promise<void>;
}

/** Launches the Electron app on the web build in `dist/`, with a fresh user-data folder, showing `markdown`. */
export async function launch(markdown: string): Promise<App> {
  const userData = await mkdtemp(path.join(tmpdir(), "suavemd-e2e-"));
  const electron = await _electron.launch({
    args: [".", `--user-data-dir=${userData}`, ...(process.platform === "linux" ? ["--no-sandbox"] : [])],
    env: { ...process.env, SUAVEMD_TEST: "1" },
  });
  const page = await electron.firstWindow();
  // Act as if the window has focus even when it doesn't, as under xvfb or while you use another window.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setFocusEmulationEnabled", { enabled: true });
  await page.waitForFunction(() => "__suave" in window);
  await page.evaluate(
    (text) => localStorage.setItem("suavemd.document", JSON.stringify({ name: "Untitled.md", text })),
    markdown,
  );
  await page.reload();
  await page.waitForFunction(() => "__suave" in window);
  return {
    electron,
    page,
    async close() {
      await electron.close();
      await rm(userData, { recursive: true, force: true });
    },
  };
}

/** What most tests need to see, with the document's cursor and selection marked. */
export async function state(page: Page) {
  // CodeMirror notices focus changes a moment later, so give the active pane time to follow focus.
  await page
    .waitForFunction(
      () =>
        document.activeElement?.closest(".pane") === document.querySelector(".pane.active") ||
        !document.activeElement?.closest(".pane"),
      undefined,
      { timeout: 1000 },
    )
    .catch(() => {});
  const raw = await page.evaluate(() => {
    const view = (window as unknown as { __suave: EditorView }).__suave;
    const { from, to } = view.state.selection.main;
    return {
      doc: view.state.doc.toString(),
      selection: { from, to },
      activePane: document.querySelector(".pane.active")?.id,
      focus: view.hasFocus ? "source" : document.activeElement?.matches(".preview-input") ? "preview" : "elsewhere",
    };
  });
  const { doc, selection, ...rest } = raw;
  return { doc: showCursor(doc, selection), ...rest };
}

/** Double-taps Ctrl, which switches panes. */
export async function doubleTapCtrl(page: Page) {
  await page.keyboard.press("Control");
  await page.keyboard.press("Control");
}

/** Clicks the preview just inside the left edge of character `index` of the rendered `text`, which puts the cursor before it. */
export async function clickPreviewText(page: Page, text: string, index: number) {
  const point = await page.evaluate(
    ([text, index]) => {
      const run = [...document.querySelectorAll("#preview [data-run]")].find((run) => run.textContent === text)!;
      const range = document.createRange();
      range.setStart(run.firstChild!, index);
      range.setEnd(run.firstChild!, index + 1);
      const rect = range.getBoundingClientRect();
      return { x: rect.left + 1, y: rect.top + rect.height / 2 };
    },
    [text, index] as const,
  );
  await page.mouse.click(point.x, point.y);
}
