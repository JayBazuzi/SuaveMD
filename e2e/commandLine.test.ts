import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, expect, test } from "vitest";
import { type App, start, state } from "./app.ts";

let app: App;
let folder: string;
afterEach(async () => {
  await app.close();
  await rm(folder, { recursive: true, force: true });
});

test("a file named on the command line is opened", async () => {
  folder = await mkdtemp(path.join(tmpdir(), "suavemd-files-"));
  const file = path.join(folder, "notes.md");
  await writeFile(file, "# Notes\n");
  app = await start([file]);
  await app.page.waitForFunction(() => document.title === "notes.md - SuaveMD");
  expect((await state(app.page)).doc).toMatchInlineSnapshot(`
    "|# Notes
    "
  `);
});
