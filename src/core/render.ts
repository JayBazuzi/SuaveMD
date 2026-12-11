import { fromMarkdown } from "mdast-util-from-markdown";
import type { AlignType, Blockquote, Definition, ListItem, Nodes, Parents, Root, Table, Text } from "mdast";
import { gfm, type Flavor } from "./flavor.ts";
import { alignRuns, type TextRun } from "./runs.ts";

export interface Rendered {
  html: string;
  runs: TextRun[];
}

export function render(source: string, flavor: Flavor = gfm): Rendered {
  const tree = fromMarkdown(source, {
    extensions: flavor.extensions,
    mdastExtensions: flavor.mdastExtensions,
  });
  return new Renderer(source, tree).render();
}

class Renderer {
  private readonly runs: TextRun[] = [];
  private readonly definitions = new Map<string, Definition>();
  private readonly hiddenPrefixes = new Map<Nodes, number>();
  private block = -1;
  private inTextBlock = false;

  constructor(
    private readonly source: string,
    private readonly tree: Root,
  ) {
    collectDefinitions(tree, this.definitions);
  }

  render(): Rendered {
    return { html: this.children(this.tree, false), runs: this.runs };
  }

  private children(parent: Parents, tight: boolean): string {
    return parent.children.map((child) => this.node(child, tight)).join("");
  }

  private node(node: Nodes, tight: boolean): string {
    const s = ` data-s="${start(node)}"`;
    switch (node.type) {
      case "root":
        return this.children(node, false);
      case "paragraph":
        return this.textBlock(() => (tight ? this.children(node, false) : `<p${s}>${this.children(node, false)}</p>`));
      case "heading":
        return this.textBlock(() => `<h${node.depth}${s}>${this.children(node, false)}</h${node.depth}>`);
      case "thematicBreak":
        return `<hr${s}>`;
      case "blockquote": {
        const alert = alertIn(node);
        if (!alert) return `<blockquote${s}>${this.children(node, false)}</blockquote>`;
        this.hiddenPrefixes.set(alert.text, alert.markerLength);
        const title = alert.kind[0] + alert.kind.slice(1).toLowerCase();
        return `<div class="markdown-alert markdown-alert-${alert.kind.toLowerCase()}"${s}><p class="markdown-alert-title">${title}</p>${this.children(node, false)}</div>`;
      }
      case "list": {
        const tag = node.ordered ? "ol" : "ul";
        const startAttribute = node.ordered && node.start !== 1 ? ` start="${node.start}"` : "";
        return `<${tag}${s}${startAttribute}>${this.children(node, !node.spread)}</${tag}>`;
      }
      case "listItem":
        if (node.checked === null || node.checked === undefined) return `<li${s}>${this.children(node, tight)}</li>`;
        return `<li class="task"${s}>${this.taskCheckbox(node)}${this.children(node, tight)}</li>`;
      case "table":
        return this.table(node, s);
      case "code":
        return this.textBlock(
          () => `<pre${s}><code>${this.text(node, node.value, codeContentStart(this.source, node))}</code></pre>`,
        );
      case "html": {
        const html = () => `<code class="raw-html"${s}>${this.text(node, node.value)}</code>`;
        return this.inTextBlock ? html() : this.textBlock(html);
      }
      case "text": {
        const hidden = this.hiddenPrefixes.get(node) ?? 0;
        return this.text(node, node.value.slice(hidden), start(node) + hidden);
      }
      case "emphasis":
        return `<em${s}>${this.children(node, false)}</em>`;
      case "strong":
        return `<strong${s}>${this.children(node, false)}</strong>`;
      case "delete":
        return `<del${s}>${this.children(node, false)}</del>`;
      case "footnoteReference":
        return `<sup class="footnote-ref"${s}>${this.text(node, node.label ?? node.identifier, start(node) + 2)}</sup>`;
      case "footnoteDefinition":
        return `<div class="footnote"${s}><span class="footnote-label">${escapeHtml(node.label ?? node.identifier)}</span>${this.children(node, false)}</div>`;
      case "inlineCode":
        return `<code${s}>${this.text(node, node.value)}</code>`;
      case "break":
        this.block++;
        return `<br${s}>`;
      case "link":
        return `<a${s}${linkAttributes(node.url, node.title)}>${this.children(node, false)}</a>`;
      case "linkReference": {
        const definition = this.definitions.get(node.identifier);
        return `<a${s}${linkAttributes(definition?.url ?? "", definition?.title)}>${this.children(node, false)}</a>`;
      }
      case "image":
        return `<img${s}${imageAttributes(node.url, node.alt, node.title)}>`;
      case "imageReference": {
        const definition = this.definitions.get(node.identifier);
        return `<img${s}${imageAttributes(definition?.url ?? "", node.alt, definition?.title)}>`;
      }
      case "definition":
        return "";
      default:
        return "children" in node ? this.children(node, false) : "";
    }
  }

  private taskCheckbox(node: ListItem): string {
    const marker = /^(?:[-*+]|\d{1,9}[.)])[ \t]+\[/.exec(this.source.slice(start(node)));
    const task = marker ? start(node) + marker[0].length : start(node);
    return `<input type="checkbox" data-task="${task}"${node.checked ? " checked" : ""}>`;
  }

  private table(node: Table, s: string): string {
    const rows = node.children.map((row, index) => {
      const tag = index === 0 ? "th" : "td";
      const cells = row.children.map(
        (cell, column) =>
          `<${tag}${alignAttribute(node.align?.[column])} data-s="${start(cell)}">${this.textBlock(() => this.children(cell, false))}</${tag}>`,
      );
      return `<tr data-s="${start(row)}">${cells.join("")}</tr>`;
    });
    const [header, ...body] = rows;
    const tbody = body.length ? `<tbody>${body.join("")}</tbody>` : "";
    return `<table${s}><thead>${header}</thead>${tbody}</table>`;
  }

  private textBlock(render: () => string): string {
    this.block++;
    const outer = this.inTextBlock;
    this.inTextBlock = true;
    const html = render();
    this.inTextBlock = outer;
    return html;
  }

  private text(node: Nodes, value: string, from = start(node)): string {
    const runs = alignRuns(this.source, from, end(node), value, this.block);
    return runs
      .map((run) => {
        const index = this.runs.push(run) - 1;
        return `<span data-run="${index}">${escapeHtml(run.text)}</span>`;
      })
      .join("");
  }
}

const alertMarker = /^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*(?:\n|$)/;

/** GitHub alerts: a block quote whose first line is a marker like [!NOTE]. */
function alertIn(quote: Blockquote): { kind: string; text: Text; markerLength: number } | undefined {
  const paragraph = quote.children[0];
  const text = paragraph?.type === "paragraph" ? paragraph.children[0] : undefined;
  if (text?.type !== "text") return undefined;
  const match = alertMarker.exec(text.value);
  return match ? { kind: match[1], text, markerLength: match[0].length } : undefined;
}

function start(node: Nodes): number {
  return node.position?.start.offset ?? 0;
}

function end(node: Nodes): number {
  return node.position?.end.offset ?? 0;
}

function alignAttribute(align: AlignType | undefined): string {
  return align ? ` style="text-align: ${align}"` : "";
}

function codeContentStart(source: string, node: Nodes): number {
  const from = start(node);
  const fenced = /^ {0,3}(`{3,}|~{3,})/.test(source.slice(from, from + 6));
  if (!fenced) return from;
  const newline = source.indexOf("\n", from);
  return newline === -1 ? end(node) : newline + 1;
}

function collectDefinitions(node: Nodes, definitions: Map<string, Definition>): void {
  if (node.type === "definition" && !definitions.has(node.identifier)) {
    definitions.set(node.identifier, node);
  }
  if ("children" in node) {
    for (const child of node.children) collectDefinitions(child, definitions);
  }
}

function linkAttributes(url: string, title: string | null | undefined): string {
  return ` href="${escapeHtml(safeUrl(url))}"${titleAttribute(title)}`;
}

function imageAttributes(url: string, alt: string | null | undefined, title: string | null | undefined): string {
  return ` src="${escapeHtml(safeUrl(url))}" alt="${escapeHtml(alt ?? "")}"${titleAttribute(title)}`;
}

function titleAttribute(title: string | null | undefined): string {
  return title ? ` title="${escapeHtml(title)}"` : "";
}

function safeUrl(url: string): string {
  return /^\s*(javascript|vbscript|data):/i.test(url) ? "" : url;
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`);
}
