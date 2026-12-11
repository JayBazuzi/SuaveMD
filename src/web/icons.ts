const svg = (body: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const magnifier = '<circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/>';
const tableGrid = (x: number, y: number, w: number, h: number) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1"/>`;
const danger = (path: string) => `<path class="danger" d="${path}"/>`;
const plus = (path: string) => `<path class="positive" d="${path}"/>`;

const icons = {
  newFile:
    '<path d="M14 2.5H6.5a1.5 1.5 0 0 0-1.5 1.5v16a1.5 1.5 0 0 0 1.5 1.5h11a1.5 1.5 0 0 0 1.5-1.5V7.5z"/><path d="M14 2.5v5h5"/>',
  openFile: '<path d="M2.5 19.5v-14a1 1 0 0 1 1-1h5l2 2.5h8a1 1 0 0 1 1 1v2.5M2.5 19.5l3-9h17l-3 9z"/>',
  saveFile:
    '<path d="M4.5 3h12l3.5 3.5v13a1.5 1.5 0 0 1-1.5 1.5h-14A1.5 1.5 0 0 1 3 19.5v-15A1.5 1.5 0 0 1 4.5 3z"/><path d="M7 3v5h9V3M7 21v-7h10v7"/>',
  saveFileAs:
    '<path d="M11 21H4.5A1.5 1.5 0 0 1 3 19.5v-15A1.5 1.5 0 0 1 4.5 3h12l3.5 3.5V10"/><path d="M7 3v5h9V3"/><path class="positive" d="M14 21v-2.5l5.5-5.5 2.5 2.5-5.5 5.5z"/>',
  bulletList:
    '<circle class="dot" cx="4.5" cy="6" r="1.4"/><circle class="dot" cx="4.5" cy="12" r="1.4"/><circle class="dot" cx="4.5" cy="18" r="1.4"/><path d="M9 6h12M9 12h12M9 18h12"/>',
  numberedList:
    '<text x="4.5" y="8.5">1</text><text x="4.5" y="14.5">2</text><text x="4.5" y="20.5">3</text><path d="M10 6h11M10 12h11M10 18h11"/>',
  taskList:
    '<rect x="2.5" y="3.5" width="6" height="6" rx="1"/><path d="M4 6.6l1.3 1.3 2.3-2.6"/><rect x="2.5" y="14.5" width="6" height="6" rx="1"/><path d="M12 6.5h9M12 17.5h9"/>',
  outdent: '<path d="M3 5h18M11 10h10M11 14h10M3 19h18M7 9l-3.5 3L7 15"/>',
  indent: '<path d="M3 5h18M11 10h10M11 14h10M3 19h18M3.5 9L7 12l-3.5 3"/>',
  blockquote: '<path d="M4 18c2.5-1 4-3 4-6V7H3.5v5H8M14 18c2.5-1 4-3 4-6V7h-4.5v5H18"/>',
  codeBlock: '<rect x="2.5" y="3.5" width="19" height="17" rx="2"/><path d="M9 9l-3 3 3 3M15 9l3 3-3 3M13 8l-2 8"/>',
  find: magnifier,
  replace: '<path d="M3 8h14M14 4.5L17.5 8 14 11.5M21 16H7M10 12.5L6.5 16l3.5 3.5"/>',
  table: `${tableGrid(2.5, 3.5, 19, 17)}<rect class="fill" x="2.5" y="3.5" width="19" height="5" rx="1"/><path d="M2.5 8.5h19M2.5 14.5h19M9 3.5v17M15 3.5v17"/>`,
  link: '<path d="M10 13.5a4.5 4.5 0 0 0 6.8.5l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.7 1.7"/><path d="M14 10.5a4.5 4.5 0 0 0-6.8-.5l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.7-1.7"/>',
  microphone:
    '<rect x="9" y="2.5" width="6" height="11.5" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7"/>',
  horizontalRule: '<path class="faint" d="M5 5h14M5 8h10M5 16h14M5 19h10"/><path d="M2.5 12h19"/>',
  tableAddRow: `${tableGrid(2.5, 2.5, 19, 11)}<path d="M2.5 8h19M9 2.5v11M15 2.5v11"/>${plus("M12 16v6M9 19h6")}`,
  tableAddColumn: `${tableGrid(2.5, 2.5, 11, 19)}<path d="M8 2.5v19M2.5 9h11M2.5 15h11"/>${plus("M16 12h6M19 9v6")}`,
  tableDeleteRow: `${tableGrid(2.5, 2.5, 19, 11)}<path d="M2.5 8h19M9 2.5v11M15 2.5v11"/>${danger("M9 16l5 5M14 16l-5 5")}`,
  tableDeleteColumn: `${tableGrid(2.5, 2.5, 11, 19)}<path d="M8 2.5v19M2.5 9h11M2.5 15h11"/>${danger("M16 9.5l5 5M21 9.5l-5 5")}`,
  sideBySide:
    '<rect x="2.5" y="4.5" width="19" height="15" rx="1.5"/><path d="M12 4.5v15M5 8h4.5M5 11h4.5M14.5 8h4.5M14.5 11h4.5"/>',
  thumbnail:
    '<rect x="2.5" y="4.5" width="19" height="15" rx="1.5"/><rect class="fill" x="13" y="12" width="6.5" height="5.5" rx="1"/><path d="M5 8h10M5 11h6"/>',
  swapPanes: '<path d="M3 8h17M16.5 4.5L20 8l-3.5 3.5M21 16H4M7.5 12.5L4 16l3.5 3.5"/>',
  outline:
    '<rect x="2.5" y="4.5" width="19" height="15" rx="1.5"/><path d="M9 4.5v15M4.5 8h2.5M4.5 11h2.5M4.5 14h2.5"/>',
  darkTheme: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z"/>',
  readingWidth: '<path d="M3 4v16M21 4v16M7 12h10M10 9l-3 3 3 3M14 9l3 3-3 3"/>',
  zoomIn: `${magnifier}<path d="M10 7v6M7 10h6"/>`,
  zoomOut: `${magnifier}<path d="M7 10h6"/>`,
  zoomReset: '<rect x="2.5" y="5.5" width="19" height="13" rx="2"/><text class="label" x="12" y="15">100</text>',
  keyboard:
    '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
  minus: '<path d="M5 12h14"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  dropdown: '<path d="M7 10l5 5 5-5"/>',
  collapse: '<path d="M6 15l6-6 6 6"/>',
};

export type IconName = keyof typeof icons;

/** An inline SVG icon, drawn with currentColor strokes. */
export function icon(name: IconName): string {
  return svg(icons[name]);
}
