import bwipjs from "bwip-js/generic";
import { describe, expect, it } from "vitest";
import { code39Runs, code39Width, isCode39Ratio } from "../../src/core/code39";
import { resolveValue } from "../../src/core/data";
import { formatDate, oneMonthAfter, setField } from "../../src/core/dates";
import { code128Bitmap, code2dBitmap } from "../../src/core/encode";
import type { FieldDef, Rotation } from "../../src/core/model";
import { barcodeAnchor, rotateBitmap90, rotateOps90 } from "../../src/core/transform";
import { escapeTspl, packBitmap } from "../../src/core/tspl";
import { toDots } from "../../src/core/units";

describe("units", () => {
  it.each([
    [203, 812, 400],
    [300, 1200, 591],
    [600, 2400, 1181],
  ])("converts mm at %i dpi", (dpi, fourInches, fiftyMm) => {
    expect(toDots(101.6, dpi)).toBe(fourInches);
    expect(toDots(50, dpi)).toBe(fiftyMm);
  });
});

describe("dates", () => {
  it("writes the local date", () => expect(formatDate(new Date(2026, 0, 5))).toBe("2026.01.05"));
  it.each([
    ["2026.09.05", "2026.10.05"],
    ["2026.12.07", "2027.01.07"],
    ["2027.01.31", "2027.02.28"],
    ["2028.01.31", "2028.02.29"],
    ["2026.12.31", "2027.01.31"],
    ["2026.02.31", null],
    ["2026.1", null],
  ])("one month after %s is %s", (from, to) => expect(oneMonthAfter(from)).toBe(to));
  it("sets EXP only from a complete MFD", () => {
    const record = { MFD: "", EXP: "2026.01.01" };
    expect(setField(record, "MFD", "2026.12.0").EXP).toBe("2026.01.01");
    expect(setField(record, "MFD", "2026.12.07").EXP).toBe("2027.01.07");
    expect(setField(record, "EXP", "2027.03.01")).toEqual({ MFD: "", EXP: "2027.03.01" });
    expect(setField({ MFD: "" }, "MFD", "2026.12.07")).toEqual({ MFD: "2026.12.07" });
  });
});

describe("code 39", () => {
  it("matches the bwip-js encoder for every character", () => {
    const all = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-. $/+%";
    const symbol = bwipjs.raw({ bcid: "code39", text: all })[0]!;
    if (!("sbs" in symbol)) throw new Error("no bars");
    // bwip-js may add a trailing gap after the stop character.
    const ours = code39Runs(all, 1, 3);
    expect(symbol.sbs.slice(0, ours.length)).toEqual(ours);
  });

  it.each([
    ["P123-4545", 39.7],
    ["Q210000", 32.4],
    ["VJ0759Y0", 36.0],
    ["KXAXR97298", 43.3],
    ["4S074984123", 46.9],
  ])("gives the width in the spec for %s", (value, mm) => {
    const width = code39Width(value.length, 2, 5);
    expect(Math.abs((width * 25.4) / 203 - mm)).toBeLessThanOrEqual(0.06);
    expect(code39Runs(value, 2, 5).reduce((a, b) => a + b)).toBe(width);
  });

  it("allows only the documented ratios", () => {
    expect([[2, 4], [2, 5], [2, 6]].every(([n, w]) => isCode39Ratio(n!, w!))).toBe(true);
    expect(isCode39Ratio(2, 7)).toBe(false);
  });
});

describe("app-rendered codes", () => {
  it("uses whole-dot modules", () => {
    const qr1 = code2dBitmap("qrcode", "TEST123", 1);
    const qr4 = code2dBitmap("qrcode", "TEST123", 4);
    expect([qr1.w, qr1.h]).toEqual([21, 21]);
    expect([qr4.w, qr4.h]).toEqual([84, 84]);
    expect(qr4.pixels[84 * 7 + 5]).toBe(qr1.pixels[21 * 1 + 1]);
    const c1 = code128Bitmap("ABC123", 1, 1);
    const c3 = code128Bitmap("ABC123", 3, 1);
    expect(c3.w).toBe(3 * c1.w);
    expect([...c1.pixels]).toEqual([...c3.pixels].filter((_, i) => i % 3 === 0));
  });
  it("fills the full height of a PDF417 symbol, with rows three modules tall", () => {
    const { w, h, pixels } = code2dBitmap("pdf417", "SAMPLE", 2);
    const row = (y: number) => pixels.slice(y * w, (y + 1) * w).join("");
    expect(h % 6).toBe(0);
    for (let y = 0; y < h; y++) {
      expect(row(y).startsWith("1".repeat(16))).toBe(true); // start pattern on every line
      expect(row(y)).toBe(row(y - (y % 6)));
    }
  });
  it("reports encoder errors", () => {
    expect(() => code128Bitmap("€", 2, 10)).toThrow();
  });
});

describe("rotation", () => {
  const box = { kind: "bar", x: 10, y: 20, w: 30, h: 5 } as const;
  it("follows the section 8 formula", () => {
    expect(rotateOps90([box], 100)[0]).toMatchObject({ x: 75, y: 10, w: 5, h: 30 });
  });
  it("comes back to the start after four turns", () => {
    let ops = rotateOps90([box], 100); // area is 200 x 100
    ops = rotateOps90(ops, 200);
    ops = rotateOps90(ops, 100);
    expect(rotateOps90(ops, 200)).toEqual([box]);
  });
  it("turns bitmap pixels clockwise", () => {
    const turned = rotateBitmap90({ w: 3, h: 2, pixels: Uint8Array.from([1, 0, 0, 1, 1, 0]) });
    expect(turned).toEqual({ w: 2, h: 3, pixels: Uint8Array.from([1, 1, 1, 0, 0, 0]) });
  });
  it.each<[Rotation, number, number]>([
    [0, 10, 20],
    [90, 40, 20],
    [180, 40, 25],
    [270, 10, 25],
  ])("anchors a barcode at %i degrees", (rotation, x, y) => {
    expect(barcodeAnchor({ ...box, rotation })).toEqual({ x, y });
  });
});

describe("TSPL encoding", () => {
  it("packs bitmaps whose width is not a multiple of 8", () => {
    const pixels = Uint8Array.from([1, 0, 0, 0, 0, 0, 0, 0, 1, 0, /**/ 0, 1, 1, 1, 1, 1, 1, 1, 0, 1]);
    const { widthBytes, data } = packBitmap({ w: 10, h: 2, pixels });
    expect(widthBytes).toBe(2);
    expect([...data]).toEqual([0b01111111, 0b01111111, 0b10000000, 0b10111111]);
  });
  it("escapes quotes and rejects anything that could break out", () => {
    expect(escapeTspl('A"B')).toBe('A\\["]B');
    for (const bad of ["A\rB", "A\nB", "\x1b!R", "A\x7f", "\\[R]", "é"])
      expect(() => escapeTspl(bad)).toThrow();
  });
});

describe("fields", () => {
  const field = (extra: Partial<FieldDef> = {}): FieldDef => ({
    key: "PART",
    label: "Part",
    required: true,
    sampleValue: "X",
    source: { type: "input" },
    ...extra,
  });
  it("mixes text and fields", () => {
    expect(resolveValue("P{{PART}}", [field()], { PART: "123-4545" })).toEqual({
      ok: true,
      value: "P123-4545",
    });
  });
  it("does not treat values as templates or replacement patterns", () => {
    expect(resolveValue("{{PART}}", [field()], { PART: "$&{{PART}}" })).toEqual({
      ok: true,
      value: "$&{{PART}}",
    });
  });
  it.each([
    ["{{NOPE}}", field(), {}, "Unknown field"],
    ["{{PART}}", field(), {}, "required"],
    ["{{PART}}", field({ pattern: "\\d+" }), { PART: "12a" }, "format"],
    ["{{PART}}", field({ maxLength: 2 }), { PART: "123" }, "longer"],
  ])("blocks %s when the data is bad", (text, def, record, message) => {
    const result = resolveValue(text, [def], record as Record<string, string>);
    expect(result).toMatchObject({ ok: false, error: expect.stringContaining(message) });
  });
});
