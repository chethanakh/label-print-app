import type { LabelStock, Printer, Rotation } from "./model";
import type { Bitmap, DrawOp, Issue } from "./ops";
import { toDots } from "./units";

export function rotateBitmap90({ w, h, pixels }: Bitmap): Bitmap {
  const out = new Uint8Array(pixels.length);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) out[x * h + (h - 1 - y)] = pixels[y * w + x]!;
  return { w: h, h: w, pixels: out };
}

/** Turns ops 90 degrees clockwise inside an area `areaHeight` dots high (spec section 8). */
export function rotateOps90(ops: DrawOp[], areaHeight: number): DrawOp[] {
  return ops.map((op): DrawOp => {
    const box = { x: areaHeight - op.y - op.h, y: op.x, w: op.h, h: op.w };
    if (op.kind === "bitmap") return { ...op, ...box, pixels: rotateBitmap90(op).pixels };
    if (op.kind === "code39")
      return { ...op, ...box, rotation: ((op.rotation + 90) % 360) as Rotation };
    return { ...op, ...box };
  });
}

export const translateOps = (ops: DrawOp[], dx: number, dy: number): DrawOp[] =>
  ops.map((op) => ({ ...op, x: op.x + dx, y: op.y + dy }));

/** TSPL barcodes rotate around their start point, so turn the final box into that point. */
export function barcodeAnchor(op: {
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: Rotation;
}): { x: number; y: number } {
  return {
    x: op.rotation === 90 || op.rotation === 180 ? op.x + op.w : op.x,
    y: op.rotation === 180 || op.rotation === 270 ? op.y + op.h : op.y,
  };
}

export const boxEdges = (op: Extract<DrawOp, { kind: "box" }>): DrawOp[] => {
  const { x, y, w, h, stroke } = op;
  return [
    { kind: "bar", x, y, w, h: stroke },
    { kind: "bar", x, y: y + h - stroke, w, h: stroke },
    { kind: "bar", x, y, w: stroke, h },
    { kind: "bar", x: x + w - stroke, y, w: stroke, h },
  ];
};

const inside = (op: DrawOp, w: number, h: number) =>
  op.x >= 0 && op.y >= 0 && op.x + op.w <= w && op.y + op.h <= h;

function clip(op: DrawOp, w: number, h: number): DrawOp[] {
  if (inside(op, w, h)) return [op];
  if (op.kind === "box") return boxEdges(op).flatMap((edge) => clip(edge, w, h));
  if (op.kind === "code39") return [];
  const x = Math.max(op.x, 0);
  const y = Math.max(op.y, 0);
  const cw = Math.min(op.x + op.w, w) - x;
  const ch = Math.min(op.y + op.h, h) - y;
  if (cw <= 0 || ch <= 0) return [];
  if (op.kind === "bar") return [{ ...op, x, y, w: cw, h: ch }];
  const pixels = new Uint8Array(cw * ch);
  for (let row = 0; row < ch; row++) {
    const start = (y - op.y + row) * op.w + (x - op.x);
    pixels.set(op.pixels.subarray(start, start + cw), row * cw);
  }
  return [{ kind: "bitmap", x, y, w: cw, h: ch, pixels }];
}

type BitmapOp = Extract<DrawOp, { kind: "bitmap" }>;

/**
 * The printer's BITMAP erases whatever is under it, so a ring and curved text would wipe
 * each other out. Joins bitmaps that overlap, and puts bitmaps before lines and barcodes.
 */
export function mergeBitmaps(ops: DrawOp[]): DrawOp[] {
  const end = (b: BitmapOp) => b.x + Math.ceil(b.w / 8) * 8; // Padding erases too.
  const merged: BitmapOp[] = [];
  for (const op of ops) {
    if (op.kind !== "bitmap") continue;
    let current = op;
    for (;;) {
      const i = merged.findIndex(
        (m) =>
          m.x < end(current) &&
          current.x < end(m) &&
          m.y < current.y + current.h &&
          current.y < m.y + m.h,
      );
      if (i < 0) break;
      const [other] = merged.splice(i, 1);
      const x = Math.min(current.x, other!.x);
      const y = Math.min(current.y, other!.y);
      const w = Math.max(current.x + current.w, other!.x + other!.w) - x;
      const h = Math.max(current.y + current.h, other!.y + other!.h) - y;
      const pixels = new Uint8Array(w * h);
      for (const part of [other!, current])
        for (let row = 0; row < part.h; row++)
          for (let col = 0; col < part.w; col++)
            if (part.pixels[row * part.w + col])
              pixels[(part.y - y + row) * w + (part.x - x + col)] = 1;
      current = { kind: "bitmap", x, y, w, h, pixels };
    }
    merged.push(current);
  }
  return [...merged, ...ops.filter((op) => op.kind !== "bitmap")];
}

export const rollWidthMm = (stock: LabelStock): number =>
  stock.widthMm * stock.columns + stock.columnGapMm * (stock.columns - 1);

export type PlacedLabel = { width: number; height: number; ops: DrawOp[]; issues: Issue[] };

/**
 * Applies the column and printer offsets, after rotation. A printer offset can
 * push the edge of a full-size border off the roll, so lines and bitmaps are
 * clipped. A cut barcode would be useless, so that blocks printing.
 */
export function placeOnRoll(
  ops: DrawOp[],
  stock: LabelStock,
  printer: Printer,
  column = 0,
): PlacedLabel {
  const width = toDots(rollWidthMm(stock), printer.dpi);
  const height = toDots(stock.heightMm, printer.dpi);
  const dx =
    toDots(column * (stock.widthMm + stock.columnGapMm), printer.dpi) +
    toDots(printer.offsetXmm, printer.dpi);
  const moved = translateOps(ops, dx, toDots(printer.offsetYmm, printer.dpi));
  const issues: Issue[] = moved
    .filter((op) => op.kind === "code39" && !inside(op, width, height))
    .map(() => ({
      level: "block",
      message: "The printer offset pushes a barcode off the label",
    }));
  return { width, height, ops: mergeBitmaps(moved.flatMap((op) => clip(op, width, height))), issues };
}
