import { render } from "../core/render.ts";
import { runPositionAt, sourceOffsetAt, type TextRun } from "../core/runs.ts";

export class Preview {
  runs: TextRun[] = [];
  readonly input = document.createElement("textarea");
  private readonly content = document.createElement("div");
  private readonly overlay = document.createElement("div");

  constructor(private readonly element: HTMLElement) {
    this.input.className = "preview-input";
    this.input.setAttribute("aria-label", "Preview input");
    this.input.spellcheck = false;
    element.append(this.content, this.overlay, this.input);
  }

  update(source: string): void {
    const rendered = render(source);
    this.content.innerHTML = rendered.html;
    this.runs = rendered.runs;
  }

  showSelection(anchor: number, head: number, focused: boolean): void {
    this.overlay.replaceChildren();
    if (anchor !== head) {
      const start = this.domPointAt(Math.min(anchor, head));
      const end = this.domPointAt(Math.max(anchor, head));
      if (start && end) {
        const range = document.createRange();
        range.setStart(start.node, start.offset);
        range.setEnd(end.node, end.offset);
        for (const rect of range.getClientRects()) {
          this.overlay.append(this.box("preview-selection", rect));
        }
      }
    }
    const rect = this.caretRectAt(head);
    if (!rect) return;
    const caret = this.box("preview-caret", rect);
    caret.style.width = "";
    caret.classList.toggle("unfocused", !focused);
    this.overlay.append(caret);
    this.input.style.left = caret.style.left;
    this.input.style.top = caret.style.top;
    caret.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  caretRectAt(sourceOffset: number): DOMRect | undefined {
    const point = this.domPointAt(sourceOffset);
    return point ? caretRect(point) : undefined;
  }

  get contentRect(): DOMRect {
    return this.content.getBoundingClientRect();
  }

  get viewportRect(): DOMRect {
    return this.element.getBoundingClientRect();
  }

  scrollBy(pixels: number): void {
    this.element.scrollTop += pixels;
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
