import type { Rotation } from "./model";

type Pixels = Uint8Array<ArrayBuffer>;

/** One byte per dot, 1 = black. */
export type Bitmap = { w: number; h: number; pixels: Pixels };

/**
 * What gets drawn, in whole printer dots. `x, y, w, h` is the final box after
 * rotation. The preview and the TSPL generator both consume this and nothing else.
 */
export type DrawOp =
  | { kind: "bar"; x: number; y: number; w: number; h: number }
  | { kind: "box"; x: number; y: number; w: number; h: number; stroke: number }
  | {
      kind: "code39";
      x: number;
      y: number;
      w: number;
      h: number;
      narrow: number;
      wide: number;
      rotation: Rotation;
      value: string;
    }
  | { kind: "bitmap"; x: number; y: number; w: number; h: number; pixels: Pixels };

export type Issue = { level: "block" | "warn"; message: string; elementId?: string };
