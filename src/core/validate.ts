import { hasCode39ShiftChars } from "./code39";
import type { Layout, LayoutItem } from "./layout";
import type { LabelStock, Printer } from "./model";
import type { DrawOp, Issue } from "./ops";
import { boxEdges, rollWidthMm } from "./transform";

type Box = { x: number; y: number; w: number; h: number };

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** A box only covers its border, not the area inside it. */
const solid = (ops: DrawOp[]): Box[] =>
  ops.flatMap((op): Box[] => (op.kind === "box" ? boxEdges(op) : [op]));

const isCode = (item: LayoutItem) => item.type === "barcode" || item.type === "code2d";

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

export function checkLayout(layout: Layout): Issue[] {
  const issues: Issue[] = [];
  layout.items.forEach((item, index) => {
    const add = (level: Issue["level"], message: string) =>
      issues.push({ level, message: `${item.name}: ${message}`, elementId: item.elementId });

    const outside = (b: Box) =>
      b.x < 0 || b.y < 0 || b.x + b.w > layout.width || b.y + b.h > layout.height;
    if (item.ops.some(outside)) add("block", "goes past the edge of the label");

    if (!isCode(item)) return;
    const others = layout.items.filter((o, i) => i !== index && (!isCode(o) || i > index));
    for (const other of others)
      if (solid(other.ops).some((b) => item.ops.some((op) => overlaps(op, b))))
        add("warn", `overlaps ${other.name}`);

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
      (other, i) =>
        i !== index &&
        solid(other.ops).some(
          (b) =>
            zones.some((z) => overlaps(z, b)) && !item.ops.some((op) => overlaps(op, b)),
        ),
    );
    if (crowded || zones.some(outside))
      add("warn", "has less than 10 narrow bars of clear space beside it");
    if (item.ops.some((op) => op.kind === "code39" && hasCode39ShiftChars(op.value)))
      add("warn", "contains $ / + or %, which some TSC models encode differently in Code 39");
  });
  return issues;
}
