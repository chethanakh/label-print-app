import { hasCode39ShiftChars } from "./code39";
import type { Layout, LayoutItem } from "./layout";
import type { LabelStock, Printer } from "./model";
import type { Issue } from "./ops";
import { boxEdges, rollWidthMm } from "./transform";

type Box = { x: number; y: number; w: number; h: number };

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

type Shape = Box & { pixels?: Uint8Array };

/** What an item really covers: a box is only its border, and text or a ring only its ink. */
const shapes = (item: LayoutItem): Shape[] =>
  isCode(item)
    ? item.ops.map(({ x, y, w, h }) => ({ x, y, w, h }))
    : item.ops.flatMap((op): Shape[] => (op.kind === "box" ? boxEdges(op) : [op]));

const isCode = (item: LayoutItem) => item.type === "barcode" || item.type === "code2d";

const inked = (s: Shape, x: number, y: number) =>
  !s.pixels || s.pixels[(y - s.y) * s.w + (x - s.x)] === 1;

function touch(a: Shape, b: Shape): boolean {
  if (!overlaps(a, b)) return false;
  if (!a.pixels && !b.pixels) return true;
  for (let y = Math.max(a.y, b.y); y < Math.min(a.y + a.h, b.y + b.h); y++)
    for (let x = Math.max(a.x, b.x); x < Math.min(a.x + a.w, b.x + b.w); x++)
      if (inked(a, x, y) && inked(b, x, y)) return true;
  return false;
}

/** True if any part of the shape lies outside the oval that fills the label. */
function outsideRound(s: Shape, width: number, height: number): boolean {
  const out = (x: number, y: number) =>
    ((x - width / 2) / (width / 2)) ** 2 + ((y - height / 2) / (height / 2)) ** 2 > 1;
  if (!s.pixels)
    return [s.x, s.x + s.w].some((x) => [s.y, s.y + s.h].some((y) => out(x, y)));
  for (let y = 0; y < s.h; y++)
    for (let x = 0; x < s.w; x++)
      if (s.pixels[y * s.w + x] && out(s.x + x + 0.5, s.y + y + 0.5)) return true;
  return false;
}

export function checkStock(stock: LabelStock, printer: Printer): Issue[] {
  const total = rollWidthMm(stock);
  return total > printer.maxWidthMm
    ? [
        {
          level: "block",
          message: `Labels are ${total.toFixed(1)} mm wide in total, but the printer's maximum is ${printer.maxWidthMm} mm`,
        },
      ]
    : [];
}

export function checkLayout(layout: Layout, shape: LabelStock["shape"] = "rect"): Issue[] {
  const issues: Issue[] = [];
  const covered = layout.items.map(shapes);
  const rank = (item: LayoutItem) => (isCode(item) ? 2 : item.type === "text" ? 1 : 0);
  layout.items.forEach((item, index) => {
    const add = (level: Issue["level"], message: string) =>
      issues.push({ level, message: `${item.name}: ${message}`, elementId: item.elementId });

    const mine = covered[index]!;
    const outside = (s: Shape) =>
      s.x < 0 ||
      s.y < 0 ||
      s.x + s.w > layout.width ||
      s.y + s.h > layout.height ||
      (shape === "round" && outsideRound(s, layout.width, layout.height));
    if (mine.some(outside)) add("block", "goes past the edge of the label");

    // Lines, boxes and rings may cross each other. Text and codes must stay clear.
    layout.items.forEach((other, i) => {
      if (rank(item) === 0 || rank(other) > rank(item)) return;
      if (rank(other) === rank(item) && i <= index) return;
      if (covered[i]!.some((b) => mine.some((a) => touch(a, b)))) add("warn", `overlaps ${other.name}`);
    });

    const quiet = item.quietZone;
    if (!quiet) return;
    if (quiet.dots < 20) add("warn", "narrow bars are under 2 dots and may not scan");
    const zones = item.ops.map(
      (op): Box =>
        quiet.axis === "x"
          ? { x: op.x - quiet.dots, y: op.y, w: op.w + 2 * quiet.dots, h: op.h }
          : { x: op.x, y: op.y - quiet.dots, w: op.w, h: op.h + 2 * quiet.dots },
    );
    const crowded = layout.items.some(
      (_, i) =>
        i !== index &&
        covered[i]!.some(
          (b) => zones.some((z) => touch(z, b)) && !mine.some((a) => touch(a, b)),
        ),
    );
    if (crowded || zones.some(outside))
      add("warn", "has less than 10 narrow bars of clear space beside it");
    if (item.ops.some((op) => op.kind === "code39" && hasCode39ShiftChars(op.value)))
      add("warn", "contains $ / + or %, which some TSC models encode differently in Code 39");
  });
  return issues;
}
