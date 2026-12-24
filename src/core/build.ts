import { layout, type Layout, type TextRasterizer } from "./layout";
import type { LabelStock, Printer, Template } from "./model";
import type { Issue } from "./ops";
import { sampleRecord } from "./data";
import { TEST_SQUARE, testPageTemplate } from "./seeds";
import { placeOnRoll, type PlacedLabel } from "./transform";
import { toDots } from "./units";
import { checkLayout, checkStock } from "./validate";

const finish = (laidOut: Layout, stock: LabelStock, printer: Printer): PlacedLabel => {
  const placed = placeOnRoll(
    laidOut.items.flatMap((item) => item.ops),
    stock,
    printer,
  );
  const issues: Issue[] = [
    ...checkStock(stock, printer),
    ...laidOut.issues,
    ...checkLayout(laidOut),
    ...placed.issues,
  ];
  return { ...placed, issues };
};

/** Lays out and checks one label with sample data. */
export const buildLabel = (
  template: Template,
  stock: LabelStock,
  printer: Printer,
  rasterizeText: TextRasterizer,
  record = sampleRecord(template.fields),
): PlacedLabel => finish(layout(template, stock, printer.dpi, record, rasterizeText), stock, printer);

export function buildTestPage(
  stock: LabelStock,
  printer: Printer,
  rasterizeText: TextRasterizer,
): PlacedLabel {
  const page = layout(testPageTemplate(stock), stock, printer.dpi, {}, rasterizeText);
  const size = toDots(TEST_SQUARE.size, printer.dpi);
  page.items.push({
    elementId: "test-square",
    name: "Solid square",
    type: "image",
    quietZone: null,
    ops: [
      {
        kind: "bitmap",
        x: toDots(TEST_SQUARE.x, printer.dpi),
        y: toDots(TEST_SQUARE.y, printer.dpi),
        w: size,
        h: size,
        pixels: new Uint8Array(size * size).fill(1),
      },
    ],
  });
  return finish(page, stock, printer);
}
