import type { LabelStock, Printer } from "./model";

/** The gap is an example. Measure the real roll before relying on it. */
export const SEED_STOCKS: LabelStock[] = [
  { id: "stock-round-50", name: "50 mm round", widthMm: 50, heightMm: 50, gapMm: 3, columns: 1, columnGapMm: 0, shape: "round" },
];

export const DEFAULT_PRINTER: Printer = {
  id: "printer-default",
  name: "TSC printer",
  dpi: 203,
  maxWidthMm: 104,
  density: 8,
  speed: null,
  direction: 1,
  offsetXmm: 0,
  offsetYmm: 0,
  connection: { type: "network", host: "", port: 9100 },
};
