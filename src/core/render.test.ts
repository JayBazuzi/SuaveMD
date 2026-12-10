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

  test("drops script URLs", () => {
    expect(html("[x](javascript:alert(1))")).toMatchInlineSnapshot(`"<p><a href="">[x]</a></p>"`);
  });
});
