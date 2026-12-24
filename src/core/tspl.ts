import { isCode39 } from "./code39";
import type { LabelStock, Printer } from "./model";
import type { Bitmap, DrawOp } from "./ops";
import { barcodeAnchor, rollWidthMm } from "./transform";

/**
 * Bit value that prints black in BITMAP data. The TSC manual never says so, but
 * its sample image only makes sense with 0 = black. The test page confirms it.
 */
export const BLACK_BIT: 0 | 1 = 0;

/** The only way user data may enter a TSPL command. */
export function escapeTspl(value: string): string {
  if (/[^\x20-\x7e]/.test(value))
    throw new Error("Printer text may only contain plain ASCII, without control characters");
  // The printer reads \[R] and \[L] as line breaks, and there is no escape for them.
  if (value.includes("\\[")) throw new Error('Printer text may not contain "\\["');
  return value.replaceAll('"', '\\["]');
}

/** Packs dots into rows of whole bytes, leftmost dot in the highest bit, padded with white. */
export function packBitmap({ w, h, pixels }: Bitmap): { widthBytes: number; data: Buffer } {
  const widthBytes = Math.ceil(w / 8);
  const data = Buffer.alloc(widthBytes * h, BLACK_BIT === 0 ? 0xff : 0x00);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (pixels[y * w + x]) data[y * widthBytes + (x >> 3)]! ^= 0x80 >> (x & 7);
  return { widthBytes, data };
}

const line = (text: string) => Buffer.from(`${text}\r\n`, "ascii");

function command(op: DrawOp): Buffer {
  switch (op.kind) {
    case "bar":
      return line(`BAR ${op.x},${op.y},${op.w},${op.h}`);
    case "box":
      // The manual defines the end point as the lower right corner, so it is the last dot.
      return line(
        `BOX ${op.x},${op.y},${op.x + op.w - 1},${op.y + op.h - 1},${op.stroke}`,
      );
    case "code39": {
      if (!isCode39(op.value)) throw new Error("Value cannot be encoded as Code 39");
      const { x, y } = barcodeAnchor(op);
      const height = op.rotation % 180 === 0 ? op.h : op.w;
      return line(
        `BARCODE ${x},${y},"39",${height},0,${op.rotation},${op.narrow},${op.wide},"${escapeTspl(op.value)}"`,
      );
    }
    case "bitmap": {
      const { widthBytes, data } = packBitmap(op);
      return Buffer.concat([
        Buffer.from(`BITMAP ${op.x},${op.y},${widthBytes},${op.h},0,`, "ascii"),
        data,
        Buffer.from("\r\n", "ascii"),
      ]);
    }
  }
}

const mm = (value: number) => `${Number(value.toFixed(2))} mm`;

export type LabelRow = { ops: DrawOp[]; copies: number };

export function generateTspl(stock: LabelStock, printer: Printer, rows: LabelRow[]): Buffer {
  const parts: Buffer[] = [
    line(`SIZE ${mm(rollWidthMm(stock))},${mm(stock.heightMm)}`),
    line(`GAP ${mm(stock.gapMm)},0 mm`),
    line(`DENSITY ${printer.density}`),
  ];
  if (printer.speed !== null) parts.push(line(`SPEED ${printer.speed}`));
  parts.push(line(`DIRECTION ${printer.direction}`));
  for (const row of rows)
    parts.push(line("CLS"), ...row.ops.map(command), line(`PRINT 1,${row.copies}`));
  return Buffer.concat(parts);
}
