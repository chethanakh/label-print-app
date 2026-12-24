import { z } from "zod";

const id = z.string().min(1);
const positive = z.number().positive();

export const RotationSchema = z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]);
export type Rotation = z.infer<typeof RotationSchema>;

export const LabelStockSchema = z.object({
  id,
  name: z.string().min(1),
  widthMm: positive,
  heightMm: positive,
  gapMm: z.number().min(0),
  columns: z.number().int().min(1),
  columnGapMm: z.number().min(0),
  /** Missing means rectangular. Round labels touch all four sides of width x height. */
  shape: z.enum(["rect", "round"]).optional(),
});
export type LabelStock = z.infer<typeof LabelStockSchema>;

export const PrinterSchema = z.object({
  id,
  name: z.string().min(1),
  dpi: z.union([z.literal(203), z.literal(300), z.literal(600)]),
  maxWidthMm: positive,
  density: z.number().int().min(0).max(15),
  speed: positive.nullable(),
  direction: z.union([z.literal(0), z.literal(1)]),
  offsetXmm: z.number(),
  offsetYmm: z.number(),
  connection: z.discriminatedUnion("type", [
    z.object({
      type: z.literal("network"),
      host: z.string(),
      port: z.number().int().min(1).max(65535),
    }),
    z.object({ type: z.literal("spooler"), printerName: z.string() }),
  ]),
});
export type Printer = z.infer<typeof PrinterSchema>;

export const FieldDefSchema = z.object({
  key: z.string().regex(/^[A-Z0-9_]+$/),
  label: z.string(),
  required: z.boolean(),
  maxLength: z.number().int().positive().optional(),
  pattern: z.string().optional(),
  defaultValue: z.string().optional(),
  sampleValue: z.string(),
  source: z.discriminatedUnion("type", [
    z.object({ type: z.literal("input") }),
    z.object({ type: z.literal("serial"), counterId: id }),
    z.object({ type: z.literal("date"), format: z.string() }),
  ]),
});
export type FieldDef = z.infer<typeof FieldDefSchema>;

const base = {
  id,
  name: z.string(),
  x: z.number(),
  y: z.number(),
  rotation: RotationSchema,
  locked: z.boolean(),
};
const dots = z.number().int().min(1);

export const LabelElementSchema = z.union([
  z.object({
    ...base,
    type: z.literal("text"),
    value: z.string(),
    font: z.string().min(1),
    /** Height of a capital letter. `y` is the top of the capitals. */
    heightMm: positive,
    bold: z.boolean(),
    align: z.enum(["left", "center", "right"]),
    boxWidthMm: positive.nullable(),
    /**
     * Runs the text clockwise around a circle, centred at the top. The element's box is
     * then the square around that circle, and letters stand on the circle's outside.
     * `spanDeg` spreads the letters over an angle; null keeps their normal spacing.
     */
    curve: z.object({ radiusMm: positive, spanDeg: positive.max(360).nullable() }).optional(),
  }),
  z.object({
    ...base,
    type: z.literal("barcode"),
    symbology: z.literal("code39"),
    value: z.string(),
    narrowDots: dots,
    wideDots: dots,
    heightMm: positive,
  }),
  z.object({
    ...base,
    type: z.literal("barcode"),
    symbology: z.literal("code128"),
    value: z.string(),
    moduleDots: dots,
    heightMm: positive,
  }),
  z.object({
    ...base,
    type: z.literal("code2d"),
    symbology: z.enum(["pdf417", "datamatrix", "qrcode"]),
    value: z.string(),
    moduleDots: dots,
  }),
  z.object({ ...base, type: z.literal("line"), widthMm: positive, heightMm: positive }),
  z.object({
    ...base,
    type: z.literal("box"),
    widthMm: positive,
    heightMm: positive,
    strokeMm: positive,
  }),
  z.object({ ...base, type: z.literal("circle"), diameterMm: positive, strokeMm: positive }),
  z.object({
    ...base,
    type: z.literal("image"),
    assetId: id,
    widthMm: positive,
    heightMm: positive,
    threshold: z.number(),
  }),
]);
export type LabelElement = z.infer<typeof LabelElementSchema>;

export const TemplateSchema = z.object({
  schemaVersion: z.literal(1),
  id,
  name: z.string().min(1),
  stockId: id,
  rotate: z.union([z.literal(0), z.literal(90)]),
  fields: z.array(FieldDefSchema),
  elements: z.array(LabelElementSchema),
});
export type Template = z.infer<typeof TemplateSchema>;
