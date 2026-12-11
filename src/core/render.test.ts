import { describe, expect, test } from "vitest";
import { render } from "./render.ts";

function html(markdown: string): string {
  return render(markdown)
    .html.replace(/ data-s="\d+"/g, "")
    .replace(/<span data-run="\d+">(.*?)<\/span>/g, "[$1]");
}

describe("render", () => {
  test("marks each run of rendered text", () => {
    expect(html("# Title\n\nSome **bold** text.")).toMatchInlineSnapshot(
      `"<h1>[Title]</h1><p>[Some ]<strong>[bold]</strong>[ text.]</p>"`,
    );
  });

  test("splits text where escapes were removed", () => {
    expect(html("a \\*b\\* c")).toMatchInlineSnapshot(`"<p>[a ][*b][* c]</p>"`);
  });

  test("renders tight lists without paragraphs", () => {
    expect(html("- one\n- two")).toMatchInlineSnapshot(`"<ul><li>[one]</li><li>[two]</li></ul>"`);
  });

  test("renders loose lists with paragraphs", () => {
    expect(html("- one\n\n- two")).toMatchInlineSnapshot(`"<ul><li><p>[one]</p></li><li><p>[two]</p></li></ul>"`);
  });

  test("renders fenced code", () => {
    expect(html("```js\nlet x;\n```")).toMatchInlineSnapshot(`"<pre><code>[let x;]</code></pre>"`);
  });

  test("resolves reference links", () => {
    expect(html("[home][h]\n\n[h]: https://example.com 'Home'")).toMatchInlineSnapshot(
      `"<p><a href="https://example.com" title="Home">[home]</a></p>"`,
    );
  });

  test("shows raw HTML as text", () => {
    expect(html("<script>alert(1)</script>")).toMatchInlineSnapshot(
      `"<code class="raw-html">[&#60;script&#62;alert(1)&#60;/script&#62;]</code>"`,
    );
  });

  test("renders GitHub alerts", () => {
    expect(html("> [!WARNING]\n> Mind the gap.")).toMatchInlineSnapshot(
      `"<div class="markdown-alert markdown-alert-warning"><p class="markdown-alert-title">Warning</p><p>[Mind the gap.]</p></div>"`,
    );
  });

  test("drops script URLs", () => {
    expect(html("[x](javascript:alert(1))")).toMatchInlineSnapshot(`"<p><a href="">[x]</a></p>"`);
  });

  test("renders tables with alignment, each cell its own block", () => {
    expect(html("| a | b |\n|:-|--:|\n| 1 | 2 |")).toMatchInlineSnapshot(
      `"<table><thead><tr><th style="text-align: left">[a]</th><th style="text-align: right">[b]</th></tr></thead><tbody><tr><td style="text-align: left">[1]</td><td style="text-align: right">[2]</td></tr></tbody></table>"`,
    );
    expect(render("| a | b |\n|-|-|\n| 1 | 2 |").runs.map((run) => `${run.text} in block ${run.block}`)).toEqual([
      "a in block 0",
      "b in block 1",
      "1 in block 2",
      "2 in block 3",
    ]);
  });

  test("renders strikethrough", () => {
    expect(html("~~gone~~")).toMatchInlineSnapshot(`"<p><del>[gone]</del></p>"`);
  });

  test("renders task list checkboxes pointing at the box's character", () => {
    const source = "- [ ] todo\n- [x] done";
    expect(html(source)).toMatchInlineSnapshot(
      `"<ul><li class="task"><input type="checkbox" data-task="3">[todo]</li><li class="task"><input type="checkbox" data-task="14" checked>[done]</li></ul>"`,
    );
    const boxes = [...render(source).html.matchAll(/data-task="(\d+)"/g)].map((match) => source[Number(match[1])]);
    expect(boxes).toEqual([" ", "x"]);
  });

  test("renders footnotes where they are written", () => {
    expect(html("See[^1].\n\n[^1]: A note.")).toMatchInlineSnapshot(
      `"<p>[See]<sup class="footnote-ref">[1]</sup>[.]</p><div class="footnote"><span class="footnote-label">1</span><p>[A note.]</p></div>"`,
    );
  });

  test("links bare URLs", () => {
    expect(html("Go to https://example.com now")).toMatchInlineSnapshot(
      `"<p>[Go to ]<a href="https://example.com">[https://example.com]</a>[ now]</p>"`,
    );
  });
});
