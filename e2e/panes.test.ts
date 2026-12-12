import { afterEach, beforeEach, expect, test } from "vitest";
import { type App, clickPreviewText, doubleTapCtrl, launch, state } from "./app.ts";

let app: App;
beforeEach(async () => {
  app = await launch("# Title\n\nOne\n\nTwo\n\nThree\n");
});
afterEach(async () => {
  await app.close();
});

test("the source pane is active and focused at start", async () => {
  expect(await state(app.page)).toMatchInlineSnapshot(`
    {
      "activePane": "source-pane",
      "doc": "|# Title

    One

    Two

    Three
    ",
      "focus": "source",
    }
  `);
});

test("double-tapping Ctrl switches to the preview and back", async () => {
  await doubleTapCtrl(app.page);
  expect(await state(app.page)).toMatchInlineSnapshot(`
    {
      "activePane": "preview-pane",
      "doc": "|# Title

    One

    Two

    Three
    ",
      "focus": "preview",
    }
  `);
  await doubleTapCtrl(app.page);
  expect(await state(app.page)).toMatchInlineSnapshot(`
    {
      "activePane": "source-pane",
      "doc": "|# Title

    One

    Two

    Three
    ",
      "focus": "source",
    }
  `);
});

test("clicking the preview makes it active", async () => {
  await clickPreviewText(app.page, "Two", 2);
  expect(await state(app.page)).toMatchInlineSnapshot(`
    {
      "activePane": "preview-pane",
      "doc": "# Title

    One

    Tw|o

    Three
    ",
      "focus": "preview",
    }
  `);
});

test("after switching panes, keys in the source still go to the cursor", async () => {
  await app.page.keyboard.press("ArrowDown");
  await app.page.keyboard.press("ArrowDown");
  await app.page.keyboard.type("A");
  await doubleTapCtrl(app.page);
  await doubleTapCtrl(app.page);
  await app.page.keyboard.press("ArrowDown");
  await app.page.keyboard.press("ArrowDown");
  await app.page.keyboard.type("B");
  expect(await state(app.page)).toMatchInlineSnapshot(`
    {
      "activePane": "source-pane",
      "doc": "# Title

    AOne

    TB|wo

    Three
    ",
      "focus": "source",
    }
  `);
});
