import masterLabelJson from "./fixtures/master-label.label.json";
import watalappanJson from "../resources/templates/watalappan.label.json";
import lokuJson from "../resources/templates/watalappan-loku.label.json";
import tatiJson from "../resources/templates/tati-dates.label.json";
import tatiPriceJson from "../resources/templates/tati-price.label.json";
import type { TextRasterizer } from "../src/core/layout";
import { TemplateSchema, type LabelStock } from "../src/core/model";
import type { DrawOp } from "../src/core/ops";
import { rasterize } from "../src/core/raster";
import { DEFAULT_PRINTER, SEED_STOCKS } from "../src/core/seeds";

export const masterLabel = TemplateSchema.parse(masterLabelJson);
export const watalappan = TemplateSchema.parse(watalappanJson);
export const loku = TemplateSchema.parse(lokuJson);
export const tati = TemplateSchema.parse(tatiJson);
export const tatiPrice = TemplateSchema.parse(tatiPriceJson);
export const round50 = SEED_STOCKS.find((s) => s.id === watalappan.stockId)!;
export const stock4x6: LabelStock = {
  id: "stock-4x6in", name: "4 x 6 in", widthMm: 101.6, heightMm: 152.4, gapMm: 3, columns: 1, columnGapMm: 0,
};
export const stock2up: LabelStock = {
  id: "stock-2up", name: "2-up", widthMm: 50, heightMm: 25, gapMm: 2, columns: 2, columnGapMm: 2,
};
export const printer = DEFAULT_PRINTER;

/** Stand-in for the browser's font engine: a lopsided pattern per character. */
export const fakeText: TextRasterizer = ({ text, capHeight, boxWidth, align, curve }) => {
  const charW = Math.max(3, Math.round(capHeight * 0.7));
  const w = curve ? Math.min(charW * text.length, curve.radius) : charW * text.length;
  const pixels = new Uint8Array(w * capHeight);
  for (let y = 0; y < capHeight; y++)
    for (let x = 0; x < w; x++)
      pixels[y * w + x] = x % charW < 2 || (y < 2 && x % charW < charW - 1) ? 1 : 0;
  if (curve)
    return {
      boxWidth: 2 * curve.radius,
      ink: { x: Math.round(curve.radius - w / 2), y: -capHeight, w, h: capHeight, pixels },
    };
  const slack = (boxWidth ?? w) - w;
  const x = align === "left" ? 0 : align === "right" ? slack : Math.round(slack / 2);
  return { boxWidth: boxWidth ?? w, ink: { x, y: 0, w, h: capHeight, pixels } };
};

/** A tiny TSPL printer, written from the manual, that shares no code with the generator. */
export function interpretTspl(data: Buffer, width: number, height: number): Uint8Array {
  const page = new Uint8Array(width * height);
  const dot = (x: number, y: number, v: number) => {
    if (x >= 0 && y >= 0 && x < width && y < height) page[y * width + x] = v;
  };
  const rect = (x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) dot(x, y, 1);
  };
  let at = 0;
  while (at < data.length) {
    if (data.toString("ascii", at, at + 7) === "BITMAP ") {
      const head = /^BITMAP (\d+),(\d+),(\d+),(\d+),0,/.exec(data.toString("latin1", at, at + 60))!;
      const [x0, y0, bytes, rows] = head.slice(1).map(Number) as [number, number, number, number];
      const start = at + head[0].length;
      for (let y = 0; y < rows; y++)
        for (let x = 0; x < bytes * 8; x++) {
          const byte = data[start + y * bytes + Math.floor(x / 8)]!;
          dot(x0 + x, y0 + y, (byte >> (7 - (x % 8))) & 1 ? 0 : 1);
        }
      at = start + bytes * rows;
      if (data.toString("ascii", at, at + 2) !== "\r\n") throw new Error("Bitmap length is wrong");
      at += 2;
      continue;
    }
    const end = data.indexOf("\r\n", at);
    const text = data.toString("ascii", at, end);
    at = end + 2;
    const n = (text.match(/\d+/g) ?? []).map(Number) as [number, number, number, number, number];
    if (text.startsWith("BAR ")) rect(n[0], n[1], n[0] + n[2] - 1, n[1] + n[3] - 1);
    if (text.startsWith("BOX ")) {
      const [x0, y0, x1, y1, t] = n;
      rect(x0, y0, x1, y0 + t - 1);
      rect(x0, y1 - t + 1, x1, y1);
      rect(x0, y0, x0 + t - 1, y1);
      rect(x1 - t + 1, y0, x1, y1);
    }
    const barcode = /^BARCODE (\d+),(\d+),"39",(\d+),0,(\d+),(\d+),(\d+),"(.*)"$/.exec(text);
    if (barcode) {
      const [ax, ay, h, rotation, narrow, wide] = barcode.slice(1, 7).map(Number) as [
        number, number, number, number, number, number,
      ];
      const w = (barcode[7]!.length + 2) * (6 * narrow + 3 * wide) + (barcode[7]!.length + 1) * narrow;
      const flat: DrawOp = {
        kind: "code39", x: 0, y: 0, w, h, narrow, wide, rotation: 0, value: barcode[7]!,
      };
      const art = rasterize([flat], w, h).pixels;
      // Turn each dot clockwise around the anchor, which is the top-left corner before turning.
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const v = art[y * w + x]!;
          if (rotation === 0) dot(ax + x, ay + y, v);
          if (rotation === 90) dot(ax - 1 - y, ay + x, v);
          if (rotation === 180) dot(ax - 1 - x, ay - 1 - y, v);
          if (rotation === 270) dot(ax + y, ay - 1 - x, v);
        }
    }
  }
  return page;
}
