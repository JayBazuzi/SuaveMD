import { textStats, type TextStats } from "../core/textStats.ts";
import { findCommand } from "./commandRegistry.ts";
import type { AppContext } from "./context.ts";
import { icon, type IconName } from "./icons.ts";
import { currentZoom, onZoomChange, setZoom, zoomLimits } from "./layout.ts";

/** Word-style status bar: word and character counts, the active pane, view buttons, and a zoom slider. */
export function setupStatusBar(context: AppContext): void {
  const bar = document.getElementById("statusbar")!;
  const words = span("status-text");
  const characters = span("status-text");
  const pane = span("status-text");
  const update = span("status-text status-update");
  update.hidden = true;
  window.suave?.onUpdateReady((version) => {
    update.textContent = `Version ${version} downloaded; it installs when you quit`;
    update.hidden = false;
  });
  const isThumbnail = () => context.main.dataset.layout === "thumb";
  const side = button(
    "sideBySide",
    "Side by side view",
    () => isThumbnail() && findCommand("toggleLayout")?.run(context),
  );
  const thumb = button(
    "thumbnail",
    "Thumbnail view",
    () => !isThumbnail() && findCommand("toggleLayout")?.run(context),
  );
  const zoomOut = button("minus", "Zoom out", () => setZoom(currentZoom() - 0.1));
  const zoomIn = button("plus", "Zoom in", () => setZoom(currentZoom() + 0.1));
  const percent = Object.assign(
    button(undefined, "Zoom to 100%", () => setZoom(1)),
    { className: "status-button zoom-percent" },
  );
  const slider = zoomSlider();
  bar.append(
    words,
    characters,
    update,
    span("status-spacer"),
    pane,
    group(side, thumb),
    group(zoomOut, slider.element, zoomIn, percent),
  );
  bar.addEventListener("mousedown", (event) => event.preventDefault());

  let pending = false;
  function refresh() {
    pending = false;
    const { from, to } = context.view.state.selection.main;
    const all = textStats(context.preview.runs);
    const selected = from === to ? undefined : textStats(context.preview.runs, from, to);
    words.textContent = count("word", "words", all, selected);
    characters.textContent = count("character", "characters", all, selected);
    pane.textContent = context.activePane() === "source" ? "Markdown pane" : "Preview pane";
    side.classList.toggle("on", !isThumbnail());
    thumb.classList.toggle("on", isThumbnail());
  }
  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(refresh);
  }
  function showZoom(zoom: number) {
    percent.textContent = `${Math.round(zoom * 100)}%`;
    slider.show(zoom);
  }

  context.onUpdate((update) => {
    if (update.docChanged || update.selectionSet) schedule();
  });
  context.onActivePaneChange(schedule);
  new MutationObserver(schedule).observe(context.main, { attributes: true, attributeFilter: ["data-layout"] });
  onZoomChange(showZoom);
  showZoom(currentZoom());
  refresh();
}

function count(unit: string, units: keyof TextStats, all: TextStats, selected?: TextStats): string {
  const total = all[units].toLocaleString();
  return selected
    ? `${selected[units].toLocaleString()} of ${total} ${units}`
    : `${total} ${all[units] === 1 ? unit : units}`;
}

/** Like Word's: 100% sits in the middle, with zooming out on the left half and in on the right. */
function zoomSlider() {
  const element = Object.assign(document.createElement("div"), { className: "zoom-slider", title: "Zoom" });
  const thumb = Object.assign(document.createElement("div"), { className: "zoom-thumb" });
  element.append(thumb);
  const { min, max } = zoomLimits;
  const toFraction = (zoom: number) =>
    zoom <= 1 ? ((zoom - min) / (1 - min)) * 0.5 : 0.5 + ((zoom - 1) / (max - 1)) * 0.5;
  const fromFraction = (fraction: number) =>
    fraction <= 0.5 ? min + (fraction / 0.5) * (1 - min) : 1 + ((fraction - 0.5) / 0.5) * (max - 1);

  function drag(event: PointerEvent) {
    const box = element.getBoundingClientRect();
    setZoom(fromFraction(Math.min(1, Math.max(0, (event.clientX - box.left) / box.width))));
  }
  element.addEventListener("pointerdown", (event) => {
    element.setPointerCapture(event.pointerId);
    drag(event);
  });
  element.addEventListener("pointermove", (event) => {
    if (element.hasPointerCapture(event.pointerId)) drag(event);
  });
  return { element, show: (zoom: number) => (thumb.style.left = `${toFraction(zoom) * 100}%`) };
}

function button(name: IconName | undefined, title: string, run: () => unknown): HTMLButtonElement {
  const element = Object.assign(document.createElement("button"), {
    type: "button",
    className: "status-button",
    title,
  });
  if (name) element.innerHTML = icon(name);
  element.addEventListener("click", run);
  return element;
}

function group(...children: HTMLElement[]): HTMLElement {
  const element = span("status-group");
  element.append(...children);
  return element;
}

function span(className: string, text = ""): HTMLElement {
  return Object.assign(document.createElement("span"), { className, textContent: text });
}
