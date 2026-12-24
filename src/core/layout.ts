import { code39Width, isCode39, isCode39Ratio } from "./code39";
import { resolveValue } from "./data";
import { circleBitmap, code128Bitmap, code2dBitmap } from "./encode";
import type { LabelElement, LabelStock, Template } from "./model";
import type { Bitmap, DrawOp, Issue } from "./ops";
import { rotateOps90, translateOps } from "./transform";
import { toDots } from "./units";

export type TextRequest = {
  text: string;
  font: string;
  bold: boolean;
  align: "left" | "center" | "right";
  capHeight: number;
  boxWidth: number | null;
  curve: { radius: number; spanDeg: number | null } | null;
};

/** `x, y` places the cropped ink relative to the text box; it may be negative. */
export type TextRaster = { boxWidth: number; ink: (Bitmap & { x: number; y: number }) | null };

/** Text needs a font engine, so the caller supplies one and core stays pure. */
export type TextRasterizer = (request: TextRequest) => TextRaster;

export type LayoutItem = {
  elementId: string;
  name: string;
  type: LabelElement["type"];
  ops: DrawOp[];
  /** Clear space a 1D barcode needs before and after it, along its reading axis. */
  quietZone: { axis: "x" | "y"; dots: number } | null;
};

export type Layout = {
  /** One printed label, in feed orientation. */
  width: number;
  height: number;
  items: LayoutItem[];
  issues: Issue[];
};

type Drawn = { w: number; h: number; ops: DrawOp[]; module?: number };

const bitmapAt0 = (bitmap: Bitmap): Drawn => ({
  w: bitmap.w,
  h: bitmap.h,
  ops: [{ kind: "bitmap", x: 0, y: 0, ...bitmap }],
});

/** Draws an element unrotated, with its box at 0,0. Throws with a message for the user. */
function draw(el: LabelElement, value: string, dpi: number, rasterize: TextRasterizer): Drawn {
  switch (el.type) {
    case "text": {
      const capHeight = Math.max(1, toDots(el.heightMm, dpi));
      const curve = el.curve && {
        radius: Math.max(1, toDots(el.curve.radiusMm, dpi)),
        spanDeg: el.curve.spanDeg,
      };
      const { boxWidth, ink } = rasterize({
        text: value,
        font: el.font,
        bold: el.bold,
        align: el.align,
        capHeight,
        curve: curve ?? null,
        boxWidth: el.boxWidthMm === null ? null : toDots(el.boxWidthMm, dpi),
      });
      const h = curve ? 2 * curve.radius : capHeight;
      return { w: boxWidth, h, ops: ink ? [{ kind: "bitmap", ...ink }] : [] };
    }
    case "barcode": {
      if (value === "") throw new Error("Barcode is empty");
      const h = Math.max(1, toDots(el.heightMm, dpi));
      if (el.symbology === "code128")
        return { ...bitmapAt0(code128Bitmap(value, el.moduleDots, h)), module: el.moduleDots };
      if (!isCode39(value))
        throw new Error(`"${value}" has characters that Code 39 cannot encode`);
      if (!isCode39Ratio(el.narrowDots, el.wideDots))
        throw new Error("Code 39 narrow:wide must be 1:2, 1:3 or 2:5");
      const w = code39Width(value.length, el.narrowDots, el.wideDots);
      return {
        w,
        h,
        module: el.narrowDots,
        ops: [
          {
            kind: "code39",
            x: 0,
            y: 0,
            w,
            h,
            narrow: el.narrowDots,
            wide: el.wideDots,
            rotation: 0,
            value,
          },
        ],
      };
    }
    case "code2d":
      if (value === "") throw new Error("2D code is empty");
      return bitmapAt0(code2dBitmap(el.symbology, value, el.moduleDots));
    case "line":
    case "box": {
      // Round the far edge rather than the size, so shapes that touch in mm touch in dots.
      const size = (start: number, length: number) =>
        Math.max(1, toDots(start + length, dpi) - toDots(start, dpi));
      const turned = el.rotation % 180 !== 0;
      const w = size(turned ? el.y : el.x, el.widthMm);
      const h = size(turned ? el.x : el.y, el.heightMm);
      if (el.type === "line") return { w, h, ops: [{ kind: "bar", x: 0, y: 0, w, h }] };
      const stroke = Math.min(w, h, Math.max(1, toDots(el.strokeMm, dpi)));
      return { w, h, ops: [{ kind: "box", x: 0, y: 0, w, h, stroke }] };
    }
    case "circle": {
      const size = Math.max(1, toDots(el.diameterMm, dpi));
      return bitmapAt0(circleBitmap(size, Math.max(1, toDots(el.strokeMm, dpi))));
    }
    case "image":
      throw new Error("Images are not supported yet");
  }
}

/** Template + record -> positioned ops for one label, before column and printer offsets. */
export function layout(
  template: Template,
  stock: LabelStock,
  dpi: number,
  record: Record<string, string>,
  rasterize: TextRasterizer,
): Layout {
  const width = toDots(stock.widthMm, dpi);
  const height = toDots(stock.heightMm, dpi);
  const items: LayoutItem[] = [];
  const issues: Issue[] = [];

  for (const el of template.elements) {
    const fail = (message: string) =>
      issues.push({ level: "block", message: `${el.name}: ${message}`, elementId: el.id });
    let value = "";
    if ("value" in el) {
      const resolved = resolveValue(el.value, template.fields, record);
      if (!resolved.ok) {
        fail(resolved.error);
        continue;
      }
      value = resolved.value;
    }
    let drawn: Drawn;
    try {
      drawn = draw(el, value, dpi, rasterize);
    } catch (e) {
      fail(e instanceof Error ? e.message : String(e));
      continue;
    }

    let { w, h, ops } = drawn;
    for (let r = 0; r < el.rotation; r += 90) {
      ops = rotateOps90(ops, h);
      [w, h] = [h, w];
    }
    ops = translateOps(ops, toDots(el.x, dpi), toDots(el.y, dpi));
    // The design is landscape and its height is the roll width.
    if (template.rotate === 90) ops = rotateOps90(ops, width);

    const sideways = (el.rotation + template.rotate) % 180 !== 0;
    items.push({
      elementId: el.id,
      name: el.name,
      type: el.type,
      ops,
      quietZone: drawn.module ? { axis: sideways ? "y" : "x", dots: 10 * drawn.module } : null,
    });
  }
  return { width, height, items, issues };
}
