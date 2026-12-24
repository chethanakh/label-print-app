import { sampleRecord } from "./data";
import { layout, type TextRasterizer } from "./layout";
import type { LabelStock, Printer, Template } from "./model";
import { placeOnRoll, type PlacedLabel } from "./transform";
import { checkLayout, checkStock } from "./validate";

/** Lays out one label, checks it and places it on the roll. */
export function buildLabel(
  template: Template,
  stock: LabelStock,
  printer: Printer,
  rasterizeText: TextRasterizer,
  record = sampleRecord(template.fields),
): PlacedLabel {
  const laidOut = layout(template, stock, printer.dpi, record, rasterizeText);
  const placed = placeOnRoll(
    laidOut.items.flatMap((item) => item.ops),
    stock,
    printer,
  );
  return {
    ...placed,
    issues: [
      ...checkStock(stock, printer),
      ...laidOut.issues,
      ...checkLayout(laidOut, stock.shape),
      ...placed.issues,
    ],
  };
}
