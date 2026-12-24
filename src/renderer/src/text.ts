import type { TextRasterizer } from "../../core/layout";

/** One family for all three scripts, so mixed text keeps the same style and weight. */
const FAMILIES = ["Noto Sans Variable", "Noto Sans Sinhala Variable", "Noto Sans Tamil Variable"]
  .map((f) => `"${f}"`)
  .join(", ");

/** Font names a template may use. Anything else falls back to normal width. */
const WIDTHS: Record<string, string> = {
  "Noto Sans": "normal",
  "Noto Sans SemiCondensed": "semi-condensed",
  "Noto Sans Condensed": "condensed",
};

/** Regular is 600, not 400: at 203 dpi thinner strokes are one dot wide and print faintly. */
const fontCss = (font: string, bold: boolean, px: number) =>
  `${bold ? 800 : 600} ${WIDTHS[font] ?? "normal"} ${px}px ${FAMILIES}`;

/** Loads every bundled font that `text` needs. Call this before `rasterizeText`. */
export async function loadFonts(text: string): Promise<void> {
  // One variable file per script covers every weight and width.
  await document.fonts.load(fontCss("Noto Sans", false, 40), `H${text}`);
}

let context: CanvasRenderingContext2D | undefined;

const segmenter = new Intl.Segmenter("si", { granularity: "grapheme" });

/** Angle of each letter from the top of the circle. Keeps Sinhala and Tamil clusters whole. */
function placeOnCurve(
  ctx: CanvasRenderingContext2D,
  text: string,
  { radius, spanDeg }: { radius: number; spanDeg: number | null },
) {
  const letters = [...segmenter.segment(text)].map(({ segment, index }) => {
    const start = ctx.measureText(text.slice(0, index)).width;
    const end = ctx.measureText(text.slice(0, index + segment.length)).width;
    return { letter: segment, middle: (start + end) / 2 };
  });
  const total = ctx.measureText(text).width;
  const length = spanDeg === null ? total : (spanDeg * Math.PI * radius) / 180;
  const extra = letters.length > 1 ? (length - total) / (letters.length - 1) : 0;
  return letters.map(({ letter, middle }, i) => ({
    letter,
    angle: (middle + i * extra - (total + extra * (letters.length - 1)) / 2) / radius,
  }));
}

/** Draws text at printer resolution, then turns it into pure black and white dots. */
export const rasterizeText: TextRasterizer = ({ text, font, bold, align, capHeight, boxWidth, curve }) => {
  context ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  const ctx = context;

  ctx.font = fontCss(font, bold, 1000);
  const capRatio = ctx.measureText("H").actualBoundingBoxAscent / 1000;
  const css = fontCss(font, bold, capHeight / capRatio);
  ctx.font = css;
  const advance = Math.ceil(ctx.measureText(text).width);
  const width = curve ? 2 * curve.radius : (boxWidth ?? advance);
  if (advance === 0) return { boxWidth: width, ink: null };
  const letters = curve ? placeOnCurve(ctx, text, curve) : [];

  // Room for accents, descenders and overhang outside the text box.
  const pad = capHeight * 2;
  const w = (curve ? width : advance) + 2 * pad;
  const h = (curve ? width : capHeight) + 2 * pad;
  ctx.canvas.width = w;
  ctx.canvas.height = h;
  ctx.font = css; // Resizing a canvas resets its state.
  if (curve) {
    ctx.textAlign = "center";
    for (const { letter, angle } of letters) {
      ctx.setTransform(1, 0, 0, 1, w / 2, h / 2);
      ctx.rotate(angle);
      ctx.fillText(letter, 0, -curve.radius);
    }
  } else ctx.fillText(text, pad, pad + capHeight);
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

  const slack = curve ? 0 : width - advance;
  const shift = align === "left" ? 0 : align === "right" ? slack : Math.round(slack / 2);
  return {
    boxWidth: width,
    ink: { x: left - pad + shift, y: top - pad, w: inkW, h: inkH, pixels },
  };
};
