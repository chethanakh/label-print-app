import bwipjs from "bwip-js/generic";
import type { Bitmap } from "./ops";

const encode = (bcid: string, text: string) => {
  try {
    return bwipjs.raw({ bcid, text })[0]!;
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    throw new Error(message.replace(/^.*?bwipp\.\w+#\d+:\s*/, ""), { cause: e });
  }
};

/** Code 128 with every module a whole number of dots. */
export function code128Bitmap(text: string, moduleDots: number, height: number): Bitmap {
  // The encoder accepts these as raw UTF-8 bytes, which scanners read back as other text.
  if (/[^\x00-\x7f]/.test(text)) throw new Error("Code 128 can only hold plain ASCII text");
  const symbol = encode("code128", text);
  if (!("sbs" in symbol)) throw new Error("Unexpected Code 128 encoder output");
  const w = symbol.sbs.reduce((a, b) => a + b, 0) * moduleDots;
  const pixels = new Uint8Array(w * height);
  let x = 0;
  symbol.sbs.forEach((modules, i) => {
    const run = modules * moduleDots;
    if (i % 2 === 0)
      for (let y = 0; y < height; y++) pixels.fill(1, y * w + x, y * w + x + run);
    x += run;
  });
  return { w, h: height, pixels };
}

/** 2D code with every module a whole number of dots. */
export function code2dBitmap(
  symbology: "pdf417" | "datamatrix" | "qrcode",
  text: string,
  moduleDots: number,
): Bitmap {
  const symbol = encode(symbology, text);
  if (!("pixs" in symbol)) throw new Error("Unexpected 2D encoder output");
  // PDF417 rows are several modules tall, but the encoder returns each row only once.
  const { pixs, pixx, pixy } = symbol;
  const rowDots = (pixy * moduleDots) / (pixs.length / pixx);
  const w = pixx * moduleDots;
  const h = pixy * moduleDots;
  const pixels = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      pixels[y * w + x] =
        pixs[Math.floor(y / rowDots) * pixx + Math.floor(x / moduleDots)] ? 1 : 0;
  return { w, h, pixels };
}

/** A ring whose outer edge fills a square `size` dots wide. */
export function circleBitmap(size: number, stroke: number): Bitmap {
  const pixels = new Uint8Array(size * size);
  const r = size / 2;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const distance = Math.hypot(x + 0.5 - r, y + 0.5 - r);
      pixels[y * size + x] = distance <= r && distance > r - stroke ? 1 : 0;
    }
  return { w: size, h: size, pixels };
}
