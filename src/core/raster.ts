import { code39Runs } from "./code39";
import type { Bitmap, DrawOp } from "./ops";
import { boxEdges } from "./transform";

/** Paints ops dot for dot, the way the printer would. This is the screen preview. */
export function rasterize(ops: DrawOp[], w: number, h: number): Bitmap {
  const pixels = new Uint8Array(w * h);
  const fill = (x: number, y: number, fw: number, fh: number, value: 0 | 1) => {
    const x0 = Math.max(0, x);
    const x1 = Math.min(w, x + fw);
    if (x1 <= x0) return;
    for (let row = Math.max(0, y); row < Math.min(h, y + fh); row++)
      pixels.fill(value, row * w + x0, row * w + x1);
  };
  const paint = (op: DrawOp) => {
    switch (op.kind) {
      case "bar":
        fill(op.x, op.y, op.w, op.h, 1);
        break;
      case "box":
        boxEdges(op).forEach(paint);
        break;
      case "bitmap":
        // BITMAP overwrites what is below it, including the white padding of the last byte.
        fill(op.x, op.y, Math.ceil(op.w / 8) * 8, op.h, 0);
        for (let y = 0; y < op.h; y++)
          for (let x = 0; x < op.w; x++)
            if (op.pixels[y * op.w + x]) fill(op.x + x, op.y + y, 1, 1, 1);
        break;
      case "code39": {
        let at = 0;
        code39Runs(op.value, op.narrow, op.wide).forEach((run, i) => {
          if (i % 2 === 0) {
            if (op.rotation === 0) fill(op.x + at, op.y, run, op.h, 1);
            else if (op.rotation === 90) fill(op.x, op.y + at, op.w, run, 1);
            else if (op.rotation === 180) fill(op.x + op.w - at - run, op.y, run, op.h, 1);
            else fill(op.x, op.y + op.h - at - run, op.w, run, 1);
          }
          at += run;
        });
      }
    }
  };
  ops.forEach(paint);
  return { w, h, pixels };
}
