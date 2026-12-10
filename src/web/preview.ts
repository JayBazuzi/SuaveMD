import { render } from "../core/render.ts";
import { runPositionAt, sourceOffsetAt, type TextRun } from "../core/runs.ts";
import type { Selection } from "../core/commands.ts";

export class Preview {
  private runs: TextRun[] = [];
  private readonly content = document.createElement("div");
  private readonly overlay = document.createElement("div");

  constructor(private readonly element: HTMLElement) {
    element.append(this.content, this.overlay);
  }

  update(source: string): void {
    const rendered = render(source);
    this.content.innerHTML = rendered.html;
    this.runs = rendered.runs;
  }

  showSelection({ from, to }: Selection, focused: boolean): void {
    this.overlay.replaceChildren();
    const start = this.domPointAt(from);
    if (!start) return;
    if (from !== to) {
      const end = this.domPointAt(to);
      if (end) {
        const range = document.createRange();
        range.setStart(start.node, start.offset);
        range.setEnd(end.node, end.offset);
        for (const rect of range.getClientRects()) {
          this.overlay.append(this.box("preview-selection", rect));
        }
      }
    }
    const caretPoint = from === to ? start : this.domPointAt(to);
    if (!caretPoint) return;
    const caret = this.box("preview-caret", caretRect(caretPoint));
    caret.classList.toggle("unfocused", !focused);
    caret.style.width = "";
    this.overlay.append(caret);
    caret.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  sourceOffsetAtPoint(x: number, y: number): number | undefined {
    const point = caretPointFromScreen(x, y);
    if (!point || !this.content.contains(point.node)) return undefined;
    const runElement = point.node.parentElement?.closest<HTMLElement>("[data-run]");
    if (point.node.nodeType === Node.TEXT_NODE && runElement) {
      return sourceOffsetAt(this.runs[Number(runElement.dataset.run)], point.offset);
    }
    const element = point.node instanceof Element ? point.node : point.node.parentElement;
    const block = element?.closest<HTMLElement>("[data-s]");
    return block ? Number(block.dataset.s) : undefined;
  }

  private domPointAt(sourceOffset: number): DomPoint | undefined {
    const position = runPositionAt(this.runs, sourceOffset);
    if (!position) return undefined;
    const text = this.content.querySelector(`[data-run="${position.runIndex}"]`)?.firstChild;
    return text ? { node: text, offset: position.offsetInRun } : undefined;
  }

  private box(className: string, rect: DOMRect): HTMLElement {
    const origin = this.element.getBoundingClientRect();
    const box = document.createElement("div");
    box.className = className;
    box.style.left = `${rect.left - origin.left + this.element.scrollLeft}px`;
    box.style.top = `${rect.top - origin.top + this.element.scrollTop}px`;
    box.style.width = `${rect.width}px`;
    box.style.height = `${rect.height}px`;
    return box;
  }
}

interface DomPoint {
  node: Node;
  offset: number;
}

function caretRect(point: DomPoint): DOMRect {
  const range = document.createRange();
  range.setStart(point.node, point.offset);
  range.collapse(true);
  const rect = range.getClientRects()[0] ?? range.getBoundingClientRect();
  if (rect.height > 0) return rect;
  return (point.node.parentElement ?? document.body).getBoundingClientRect();
}

function caretPointFromScreen(x: number, y: number): DomPoint | undefined {
  if (document.caretPositionFromPoint) {
    const position = document.caretPositionFromPoint(x, y);
    return position ? { node: position.offsetNode, offset: position.offset } : undefined;
  }
  const range = document.caretRangeFromPoint(x, y);
  return range ? { node: range.startContainer, offset: range.startOffset } : undefined;
}
