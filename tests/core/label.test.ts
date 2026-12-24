import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildLabel, buildTestPage } from "../../src/core/build";
import { layout } from "../../src/core/layout";
import type { LabelElement, Printer, Rotation, Template } from "../../src/core/model";
import { rasterize } from "../../src/core/raster";
import { SEED_STOCKS } from "../../src/core/seeds";
import { placeOnRoll, type PlacedLabel } from "../../src/core/transform";
import { generateTspl } from "../../src/core/tspl";
import { checkLayout, checkStock } from "../../src/core/validate";
import { fakeText, interpretTspl, masterLabel, printer, stock4x6 } from "../helpers";

const tspl = (label: PlacedLabel, p: Printer = printer) =>
  generateTspl(stock4x6, p, [{ ops: label.ops, copies: 1 }]);

const expectSameAsPreview = (label: PlacedLabel, p?: Printer) => {
  const preview = rasterize(label.ops, label.width, label.height).pixels;
  const printed = interpretTspl(tspl(label, p), label.width, label.height);
  expect(Buffer.compare(Buffer.from(preview), Buffer.from(printed))).toBe(0);
};

const golden = (name: string, data: Buffer) => {
  const path = fileURLToPath(new URL(`../golden/${name}`, import.meta.url));
  if (process.env.UPDATE_GOLDEN) writeFileSync(path, data);
  if (!existsSync(path)) throw new Error(`Missing ${path}. Run with UPDATE_GOLDEN=1 to create it.`);
  expect(data.equals(readFileSync(path)), `${name} changed`).toBe(true);
};

const template = (elements: LabelElement[], rotate: 0 | 90 = 0): Template => ({
  schemaVersion: 1,
  id: "t",
  name: "t",
  stockId: stock4x6.id,
  rotate,
  fields: [],
  elements,
});
const code39 = (extra: object = {}): LabelElement =>
  ({
    id: "b",
    name: "Barcode",
    type: "barcode",
    symbology: "code39",
    value: "AB12",
    narrowDots: 2,
    wideDots: 5,
    heightMm: 10,
    x: 30,
    y: 30,
    rotation: 0,
    locked: false,
    ...extra,
  }) as LabelElement;
const build = (t: Template, p = printer) => buildLabel(t, stock4x6, p, fakeText);
const messages = (label: PlacedLabel) => label.issues.map((i) => `${i.level}: ${i.message}`);

describe("Master Label", () => {
  it("produces the exact part barcode from the M1 acceptance criteria", () => {
    const text = tspl(build(masterLabel)).toString("latin1");
    expect(text).toContain('\r\nBARCODE 518,100,"39",100,0,90,2,5,"P123-4545"\r\n');
    expect(text.startsWith("SIZE 101.6 mm,152.4 mm\r\nGAP 3 mm,0 mm\r\nDENSITY 8\r\nDIRECTION 1\r\nCLS\r\n")).toBe(true);
    expect(text.endsWith("PRINT 1,1\r\n")).toBe(true);
  });
  it("has no problems with sample data", () => {
    expect(messages(build(masterLabel))).toEqual([]);
  });
  it("matches the golden file", () => golden("master-label-203.prn", tspl(build(masterLabel))));
  it("prints exactly what the preview shows", () => expectSameAsPreview(build(masterLabel)));
});

describe("test page", () => {
  const page = buildTestPage(stock4x6, printer, fakeText);
  it("matches the golden file", () => golden("test-page-203.prn", tspl(page)));
  it("prints exactly what the preview shows", () => expectSameAsPreview(page));
  it.each([203, 300, 600] as const)("has a 50 mm ruler and no problems at %i dpi", (dpi) => {
    const p = { ...printer, dpi };
    for (const stock of SEED_STOCKS.slice(0, 2))
      expect(messages(buildTestPage(stock, p, fakeText))).toEqual([]);
    const ruler = buildTestPage(stock4x6, p, fakeText).ops.filter(
      (op) => op.kind === "bar" && op.x + op.w <= (60 * dpi) / 25.4,
    );
    const length = Math.max(...ruler.map((o) => o.x + o.w)) - Math.min(...ruler.map((o) => o.x));
    expect(Math.abs((length * 25.4) / dpi - 50)).toBeLessThan(0.15);
  });
});

describe("layout", () => {
  it.each<[Rotation, 0 | 90]>([
    [0, 0], [90, 0], [180, 0], [270, 0], [0, 90], [90, 90], [180, 90], [270, 90],
  ])("keeps preview and TSPL the same at %i degrees on a label turned %i", (rotation, rotate) => {
    const at = { rotation, locked: false };
    const label = build(
      template(
        [
          code39({ rotation }),
          { ...at, id: "t", name: "T", type: "text", value: "Hi there", font: "x", heightMm: 4, bold: false, align: "left", boxWidthMm: null, x: 5, y: 5 },
          { ...at, id: "q", name: "Q", type: "code2d", symbology: "datamatrix", value: "ABC", moduleDots: 3, x: 80, y: 70 },
          { ...at, id: "r", name: "R", type: "box", widthMm: 12, heightMm: 6, strokeMm: 0.7, x: 75, y: 5 },
        ],
        rotate,
      ),
    );
    expect(label.issues).toEqual([]);
    expect(label.ops.every((op) => [op.x, op.y, op.w, op.h].every(Number.isInteger))).toBe(true);
    expectSameAsPreview(label);
  });

  it("applies printer offsets after rotation and clips the border", () => {
    const p = { ...printer, offsetXmm: -1, offsetYmm: 0.5 };
    const label = build(masterLabel, p);
    expect(tspl(label, p).toString("latin1")).toContain("BARCODE 510,104,");
    expect(label.ops.every((op) => op.x >= 0 && op.y >= 0)).toBe(true);
    expectSameAsPreview(label, p);
  });

  it("shifts later columns", () => {
    const stock = SEED_STOCKS[3]!;
    const items = layout(template([code39({ x: 5, y: 5 })]), stock, 203, {}, fakeText).items;
    const x = (column: number) => placeOnRoll(items[0]!.ops, stock, printer, column).ops[0]!.x;
    expect(x(1) - x(0)).toBe(416); // 52 mm
  });
});

describe("checks", () => {
  it.each([
    ["past the edge", code39({ x: 90 }), "block: Barcode: goes past the edge"],
    ["bad Code 39 data", code39({ value: "abc" }), "block: Barcode: \"abc\" has characters"],
    ["thin bars", code39({ narrowDots: 1, wideDots: 3 }), "warn: Barcode: narrow bars are under 2"],
    ["shift characters", code39({ value: "A/B" }), "warn: Barcode: contains $ / + or %"],
    ["quiet zone at the edge", code39({ x: 1 }), "warn: Barcode: has less than 10"],
  ])("reports %s", (_, element, message) => {
    expect(messages(build(template([element]))).join("\n")).toContain(message);
  });

  it("reports overlaps, but not for a box around a barcode", () => {
    const shape = { id: "s", name: "Shape", rotation: 0, locked: false } as const;
    const line: LabelElement = { ...shape, type: "line", x: 35, y: 35, widthMm: 5, heightMm: 1 };
    const box: LabelElement = { ...shape, type: "box", x: 10, y: 10, widthMm: 80, heightMm: 60, strokeMm: 1 };
    expect(messages(build(template([code39(), line])))).toEqual(["warn: Barcode: overlaps Shape"]);
    expect(messages(build(template([code39(), box])))).toEqual([]);
  });

  it("blocks a roll wider than the printer", () => {
    expect(checkStock({ ...stock4x6, columns: 2 }, printer)[0]?.level).toBe("block");
  });

  it("does not stop checking after a failed element", () => {
    const bad = layout(template([code39({ value: "" }), code39({ x: 95 })]), stock4x6, 203, {}, fakeText);
    expect(bad.issues).toHaveLength(1);
    expect(checkLayout(bad).some((i) => i.level === "block")).toBe(true);
  });
});
