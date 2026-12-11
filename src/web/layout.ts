import { oneDark } from "@codemirror/theme-one-dark";
import { registerCommands } from "./commandRegistry.ts";
import type { AppContext, Pane } from "./context.ts";

type Layout = "side" | "thumb";
type Theme = "light" | "dark";
const widths = { narrow: "34em", medium: "48em", full: "100%" } as const;
type Width = keyof typeof widths;

export const zoomLimits = { min: 0.5, max: 3 };

const store = {
  get: <T extends string>(key: string, fallback: T, allowed: readonly string[]): T => {
    const value = localStorage.getItem(`suavemd.${key}`);
    return value !== null && allowed.includes(value) ? (value as T) : fallback;
  },
  set: (key: string, value: string) => localStorage.setItem(`suavemd.${key}`, value),
};

let zoom = Number(localStorage.getItem("suavemd.zoom")) || 1;
const zoomListeners: ((zoom: number) => void)[] = [];

export function currentZoom(): number {
  return zoom;
}

export function setZoom(next: number): void {
  zoom = Math.min(zoomLimits.max, Math.max(zoomLimits.min, Math.round(next * 10) / 10));
  store.set("zoom", String(zoom));
  for (const listener of zoomListeners) listener(zoom);
}

export function onZoomChange(listener: (zoom: number) => void): void {
  zoomListeners.push(listener);
}

/** Side-by-side and thumbnail layouts, swapping, zoom, theme, and reading width. */
export function setupLayout(context: AppContext): void {
  const root = document.documentElement;
  let layout = store.get<Layout>("layout", "side", ["side", "thumb"]);
  let first = store.get<Pane>("first", "source", ["source", "preview"]);
  let theme = store.get<Theme>("theme", "light", ["light", "dark"]);
  let width = store.get<Width>("width", "full", Object.keys(widths));

  function redraw() {
    context.view.requestMeasure();
    window.dispatchEvent(new Event("resize"));
  }

  function apply() {
    context.main.dataset.layout = layout;
    context.main.dataset.first = first;
    root.dataset.theme = theme;
    root.style.setProperty("--zoom", String(zoom));
    root.style.setProperty("--reading-width", widths[width]);
    context.view.dispatch({ effects: context.sourceTheme.reconfigure(theme === "dark" ? oneDark : []) });
    redraw();
  }

  onZoomChange(apply);

  context.onActivePaneChange((pane) => {
    if (layout !== "thumb" || pane === first) return;
    first = pane;
    store.set("first", first);
    apply();
  });

  // In thumbnail layout, clicking the small pane just gives it focus, which then makes it the big one.
  for (const [pane, element] of [
    ["source", context.sourcePane],
    ["preview", context.previewPane],
  ] as const) {
    element.addEventListener(
      "mousedown",
      (event) => {
        if (layout !== "thumb" || pane === first) return;
        event.preventDefault();
        event.stopPropagation();
        context.focusPane(pane);
      },
      true,
    );
  }

  registerCommands(
    {
      id: "toggleLayout",
      label: "Thumbnail view",
      group: "View",
      key: "Mod-\\",
      run: (c) => {
        layout = layout === "side" ? "thumb" : "side";
        // The focused pane is the big one in thumbnail view.
        if (layout === "thumb") first = c.activePane();
        store.set("layout", layout);
        store.set("first", first);
        apply();
        return true;
      },
    },
    {
      id: "swapPanes",
      label: "Swap panes",
      group: "View",
      key: "Mod-Shift-\\",
      run: (c) => {
        first = first === "source" ? "preview" : "source";
        store.set("first", first);
        apply();
        if (layout === "thumb") c.focusPane(first);
        return true;
      },
    },
    { id: "zoomIn", label: "Zoom in", group: "View", key: "Mod-=", run: () => (setZoom(zoom + 0.1), true) },
    { id: "zoomOut", label: "Zoom out", group: "View", key: "Mod--", run: () => (setZoom(zoom - 0.1), true) },
    { id: "zoomReset", label: "Reset zoom", group: "View", run: () => (setZoom(1), true) },
    {
      id: "toggleTheme",
      label: "Dark theme",
      group: "View",
      run: () => {
        theme = theme === "light" ? "dark" : "light";
        store.set("theme", theme);
        apply();
        return true;
      },
    },
    {
      id: "readingWidth",
      label: "Reading width",
      group: "View",
      run: () => {
        const names = Object.keys(widths) as Width[];
        width = names[(names.indexOf(width) + 1) % names.length];
        store.set("width", width);
        apply();
        return true;
      },
    },
  );

  apply();
}
