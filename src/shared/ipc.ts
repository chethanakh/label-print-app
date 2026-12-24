import { z } from "zod";
import { isCode39 } from "../core/code39";
import { LabelStockSchema, PrinterSchema, RotationSchema } from "../core/model";

// Shared by the renderer (types) and the main process (runtime validation).

const at = z.number().int().min(0).max(100_000);
const size = z.number().int().min(1).max(100_000);
const box = { x: at, y: at, w: size, h: size };

export const DrawOpSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("bar"), ...box }),
  z.object({ kind: z.literal("box"), ...box, stroke: size }),
  z.object({
    kind: z.literal("code39"),
    ...box,
    narrow: size,
    wide: size,
    rotation: RotationSchema,
    value: z.string().refine(isCode39, "Not valid Code 39"),
  }),
  z
    .object({ kind: z.literal("bitmap"), ...box, pixels: z.instanceof(Uint8Array) })
    .refine((op) => op.pixels.length === op.w * op.h, "Bitmap size does not match its data"),
]);

export const PrintRequestSchema = z.object({
  jobName: z.string().min(1).max(200),
  printer: PrinterSchema,
  stock: LabelStockSchema,
  rows: z
    .array(z.object({ ops: z.array(DrawOpSchema), copies: z.number().int().min(1).max(9999) }))
    .min(1),
});
export type PrintRequest = z.infer<typeof PrintRequestSchema>;

const EntrySchema = z.object({ usedAt: z.iso.datetime(), values: z.record(z.string(), z.string()) });
/** Field values that were printed or exported. */
export type Entry = z.infer<typeof EntrySchema>;

export const SettingsSchema = z.object({
  printer: PrinterSchema,
  /** The last typed field values, per template id. */
  values: z.record(z.string(), z.record(z.string(), z.string())).default({}),
  /** Earlier entries per template id, newest first. */
  history: z.record(z.string(), z.array(EntrySchema)).default({}),
});
export type Settings = z.infer<typeof SettingsSchema>;

/** "sent" only means the data left the app. It does not prove that a label came out. */
export type JobResult =
  | { state: "sent"; bytes: number; path?: string }
  | { state: "failed"; error: string }
  | { state: "cancelled" };

export type Api = {
  getSettings(): Promise<Settings>;
  saveSettings(settings: Settings): Promise<void>;
  listSystemPrinters(): Promise<string[]>;
  print(request: PrintRequest): Promise<JobResult>;
  printVirtual(request: PrintRequest): Promise<JobResult>;
  exportPrn(request: PrintRequest): Promise<JobResult>;
  openVirtualFolder(): Promise<void>;
};
