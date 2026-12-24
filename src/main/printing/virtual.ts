import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const safeFileName = (name: string): string =>
  name.replace(/[^\p{L}\p{M}\p{N} _-]/gu, "_").trim().slice(0, 80) || "label";

let counter = 0;

/** Writes the exact bytes a printer would receive to a new file, and returns its path. */
export async function writeVirtual(folder: string, jobName: string, data: Buffer): Promise<string> {
  await mkdir(folder, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const path = join(folder, `${stamp}-${++counter}-${safeFileName(jobName)}.prn`);
  await writeFile(path, data, { flag: "wx" });
  return path;
}
