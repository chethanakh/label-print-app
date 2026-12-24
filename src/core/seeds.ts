import type { LabelElement, LabelStock, Printer, Template } from "./model";

/** Gaps are examples. Measure the real roll before relying on them. */
export const SEED_STOCKS: LabelStock[] = [
  { id: "stock-4x6in", name: "4 x 6 in", widthMm: 101.6, heightMm: 152.4, gapMm: 3, columns: 1, columnGapMm: 0 },
  { id: "stock-100x50", name: "100 x 50 mm", widthMm: 100, heightMm: 50, gapMm: 3, columns: 1, columnGapMm: 0 },
  { id: "stock-50x25", name: "50 x 25 mm", widthMm: 50, heightMm: 25, gapMm: 2, columns: 1, columnGapMm: 0 },
  { id: "stock-50x25-2up", name: "50 x 25 mm, 2-up", widthMm: 50, heightMm: 25, gapMm: 2, columns: 2, columnGapMm: 2 },
];

export const DEFAULT_PRINTER: Printer = {
  id: "printer-default",
  name: "TSC printer",
  dpi: 203,
  maxWidthMm: 104,
  density: 8,
  speed: null,
  direction: 1,
  offsetXmm: 0,
  offsetYmm: 0,
  connection: { type: "network", host: "", port: 9100 },
};

type NewElement = LabelElement extends infer E
  ? E extends LabelElement
    ? Omit<E, "id" | "rotation" | "locked">
    : never
  : never;

/** Hardware test page (spec section 10). Needs a label of at least 100 x 50 mm. */
export function testPageTemplate(stock: LabelStock): Template {
  const text = (value: string, x: number, y: number, heightMm = 2): NewElement => ({
    type: "text",
    name: `Text "${value}"`,
    value,
    x,
    y,
    heightMm,
    font: "Noto Sans",
    bold: false,
    align: "left",
    boxWidthMm: null,
  });
  const line = (name: string, x: number, y: number, widthMm: number, heightMm: number): NewElement => ({
    type: "line",
    name,
    x,
    y,
    widthMm,
    heightMm,
  });
  const elements: NewElement[] = [
    { type: "box", name: "Border", x: 0, y: 0, widthMm: stock.widthMm, heightMm: stock.heightMm, strokeMm: 0.5 },
    text("TSC test page", 5, 4, 3),
    // Outer edges of the end ticks are exactly 50 mm apart.
    line("Ruler", 5, 14, 50, 0.3),
    ...[0, 10, 20, 30, 40].map((mm) => line(`Ruler ${mm} mm`, 5 + mm, 11, 0.3, 3)),
    line("Ruler 50 mm", 54.7, 11, 0.3, 3),
    text("50 mm, outer edge to outer edge", 5, 16),
    {
      type: "barcode",
      name: "Code 39 TEST123",
      symbology: "code39",
      value: "TEST123",
      x: 5,
      y: 23,
      narrowDots: 2,
      wideDots: 5,
      heightMm: 12,
    },
    text("TEST123", 5, 37),
    { type: "code2d", name: "QR code", symbology: "qrcode", value: "TEST123", x: 64, y: 5, moduleDots: 4 },
    text("QR: TEST123", 64, 18),
    text("this square must be solid black", 48, 42),
  ];
  return {
    schemaVersion: 1,
    id: "test-page",
    name: "Test page",
    stockId: stock.id,
    rotate: 0,
    fields: [],
    elements: elements.map(
      (el, i) => ({ ...el, id: `test-${i}`, rotation: 0, locked: true }) as LabelElement,
    ),
  };
}

/** Where the solid square goes, in mm. It must be a bitmap, so it is not a template element. */
export const TEST_SQUARE = { x: 64, y: 26, size: 12 };
