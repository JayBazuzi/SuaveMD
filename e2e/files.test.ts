import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { type App, launch, state } from "./app.ts";

let app: App;
let folder: string;
let file: string;
beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), "suavemd-files-"));
  file = path.join(folder, "doc.md");
  await writeFile(file, "One\n");
  app = await launch("One\n", file);
});
afterEach(async () => {
  await app.close();
  await rm(folder, { recursive: true, force: true });
});

/** Answers the next `confirm` with `answer`, and records its message in `window.confirmed`. */
async function answerConfirm(answer: boolean) {
  await app.page.evaluate((answer) => {
    window.confirm = (message) => (((window as unknown as { confirmed: string }).confirmed = message ?? ""), answer);
  }, answer);
}

async function waitForDoc(text: string) {
  await app.page.waitForFunction(
    (text) =>
      (window as unknown as { __suave: { state: { doc: { toString(): string } } } }).__suave.state.doc.toString() ===
      text,
    text,
  );
}

test("a change on disk is loaded", async () => {
  await writeFile(file, "One\nTwo\n");
  await waitForDoc("One\nTwo\n");
  expect((await state(app.page)).doc).toMatchInlineSnapshot(`
    "|One
    Two
    "
  `);
});

test("a change on disk with unsaved edits asks, and can reload", async () => {
  await answerConfirm(true);
  await app.page.keyboard.type("X");
  await writeFile(file, "Disk\n");
  await waitForDoc("Disk\n");
  expect(await app.page.evaluate(() => (window as unknown as { confirmed: string }).confirmed)).toMatchInlineSnapshot(
    `"doc.md changed on disk. Reload it and lose your changes, or Cancel to overwrite it?"`,
  );
});

test("a change on disk with unsaved edits asks, and can overwrite", async () => {
  await answerConfirm(false);
  await app.page.keyboard.type("X");
  await writeFile(file, "Disk\n");
  await app.page.waitForFunction(() => "confirmed" in window);
  await expect.poll(() => readFile(file, "utf8")).toBe("XOne\n");
  expect((await state(app.page)).doc).toMatchInlineSnapshot(`
    "X|One
    "
  `);
});
