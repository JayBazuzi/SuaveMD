import type { EditorView } from "@codemirror/view";
import type { AppContext, Pane } from "./context.ts";

const userScrollMilliseconds = 300;

interface Anchor {
  sourceOffset: number;
  /** Distance from the top of the preview's content. */
  previewY: number;
}

/**
 * When the user scrolls one pane with the wheel or scrollbar, scrolls the other to the same place.
 * Scrolling the caret into view, or the scrolling this does, doesn't count as the user scrolling.
 */
export function setupSyncScroll({ view, previewElement }: AppContext): void {
  const scrollers: Record<Pane, HTMLElement> = { source: view.scrollDOM, preview: previewElement };
  let wheeled: { pane: Pane; at: number } | undefined;
  let draggingScrollbar: Pane | undefined;
  window.addEventListener("pointerup", () => (draggingScrollbar = undefined));

  for (const pane of ["source", "preview"] as const) {
    const scroller = scrollers[pane];
    const userScrolling = () =>
      draggingScrollbar === pane || (wheeled?.pane === pane && performance.now() - wheeled.at < userScrollMilliseconds);
    scroller.addEventListener("wheel", () => (wheeled = { pane, at: performance.now() }), { passive: true });
    scroller.addEventListener("pointerdown", (event) => {
      if (event.target === scroller) draggingScrollbar = pane;
    });
    scroller.addEventListener("scroll", () => {
      if (!userScrolling()) return;
      if (wheeled?.pane === pane) wheeled.at = performance.now();
      const other = pane === "source" ? scrollers.preview : scrollers.source;
      if (atBottom(scroller)) other.scrollTop = other.scrollHeight;
      else if (pane === "source") other.scrollTop = previewYAt(previewElement, sourceOffsetAtTop(view));
      else scrollSourceTo(view, sourceOffsetAt(previewElement, previewElement.scrollTop));
    });
  }
}

function atBottom(scroller: HTMLElement): boolean {
  return scroller.scrollTop > 0 && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
}

function sourceOffsetAtTop(view: EditorView): number {
  const height = view.scrollDOM.getBoundingClientRect().top - view.documentTop;
  const line = view.lineBlockAtHeight(height);
  const fraction = Math.min(1, Math.max(0, (height - line.top) / line.height));
  return line.from + Math.round(fraction * line.length);
}

function scrollSourceTo(view: EditorView, offset: number): void {
  const line = view.lineBlockAt(offset);
  const fraction = line.length ? (offset - line.from) / line.length : 0;
  const scrollerTop = view.scrollDOM.getBoundingClientRect().top;
  view.scrollDOM.scrollTop += view.documentTop + line.top + fraction * line.height - scrollerTop;
}

/** Points where a preview block's top lines up with its start in the source, in order down the page. */
function anchors(previewElement: HTMLElement): Anchor[] {
  const top = previewElement.getBoundingClientRect().top - previewElement.scrollTop;
  const result: Anchor[] = [{ sourceOffset: 0, previewY: 0 }];
  for (const block of previewElement.querySelectorAll<HTMLElement>("[data-s]")) {
    const anchor = { sourceOffset: Number(block.dataset.s), previewY: block.getBoundingClientRect().top - top };
    const last = result[result.length - 1];
    if (anchor.sourceOffset > last.sourceOffset && anchor.previewY > last.previewY) result.push(anchor);
  }
  return result;
}

function previewYAt(previewElement: HTMLElement, sourceOffset: number): number {
  return interpolate(anchors(previewElement), "sourceOffset", "previewY", sourceOffset);
}

function sourceOffsetAt(previewElement: HTMLElement, previewY: number): number {
  return Math.round(interpolate(anchors(previewElement), "previewY", "sourceOffset", previewY));
}

function interpolate(points: Anchor[], from: keyof Anchor, to: keyof Anchor, value: number): number {
  const after = points.findIndex((point) => point[from] > value);
  if (after === -1) return points[points.length - 1][to];
  const [a, b] = [points[Math.max(0, after - 1)], points[after]];
  if (a === b) return a[to];
  return a[to] + ((value - a[from]) / (b[from] - a[from])) * (b[to] - a[to]);
}
