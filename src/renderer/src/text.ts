import type { TextRasterizer } from "../../core/layout";

const FALLBACKS = ["Noto Sans", "Noto Sans Sinhala", "Noto Sans Tamil"];

const fontCss = (family: string, bold: boolean, px: number) =>
  `${bold ? 700 : 400} ${px}px ${[...new Set([family, ...FALLBACKS])].map((f) => `"${f}"`).join(", ")}`;

/** Loads every bundled font that `text` needs. Call this before `rasterizeText`. */
export async function loadFonts(text: string): Promise<void> {
  await Promise.all(
    FALLBACKS.flatMap((family) =>
      [400, 700].map((weight) => document.fonts.load(`${weight} 40px "${family}"`, `H${text}`)),
    ),
  );
}

let context: CanvasRenderingContext2D | undefined;

/** Draws text at printer resolution, then turns it into pure black and white dots. */
export const rasterizeText: TextRasterizer = ({ text, font, bold, align, capHeight, boxWidth }) => {
  context ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  const ctx = context;

  ctx.font = fontCss(font, bold, 1000);
  const capRatio = ctx.measureText("H").actualBoundingBoxAscent / 1000;
  const css = fontCss(font, bold, capHeight / capRatio);
  ctx.font = css;
  const advance = Math.ceil(ctx.measureText(text).width);
  const width = boxWidth ?? advance;
  if (advance === 0) return { boxWidth: width, ink: null };

  // Room for accents, descenders and overhang outside the text box.
  const pad = capHeight * 2;
  const w = advance + 2 * pad;
  const h = capHeight + 2 * pad;
  ctx.canvas.width = w;
  ctx.canvas.height = h;
  ctx.font = css; // Resizing a canvas resets its state.
  ctx.fillText(text, pad, pad + capHeight);
  const rgba = ctx.getImageData(0, 0, w, h).data;
  const isInk = (x: number, y: number) => rgba[(y * w + x) * 4 + 3]! >= 128;

  let [left, right, top, bottom] = [w, -1, h, -1];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (isInk(x, y)) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = y;
      }
  if (right < 0) return { boxWidth: width, ink: null };

  const inkW = right - left + 1;
  const inkH = bottom - top + 1;
  const pixels = new Uint8Array(inkW * inkH);
  for (let y = 0; y < inkH; y++)
    for (let x = 0; x < inkW; x++) pixels[y * inkW + x] = isInk(left + x, top + y) ? 1 : 0;

  const slack = width - advance;
  const shift = align === "left" ? 0 : align === "right" ? slack : Math.round(slack / 2);
  return {
    boxWidth: width,
    ink: { x: left - pad + shift, y: top - pad, w: inkW, h: inkH, pixels },
  };
};
