import { copyFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { DEFAULT_PRINTER } from "../core/seeds";
import { SettingsSchema, type Settings } from "../shared/ipc";

// A JSON file is enough for M1. SQLite replaces it when templates and stocks are saved (M2).

export async function readSettings(path: string): Promise<Settings> {
  try {
    return SettingsSchema.parse(JSON.parse(await readFile(path, "utf8")));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") {
      console.error(`Ignoring unreadable settings in ${path}:`, e);
      // The next save replaces the file, so keep a copy: it holds the user's earlier entries.
      await copyFile(path, `${path}.unreadable`).catch(() => {});
    }
    return { printer: DEFAULT_PRINTER, values: {}, history: {} };
  }
}

let last: Promise<void> = Promise.resolve();

export function writeSettings(path: string, settings: Settings): Promise<void> {
  const write = async () => {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(`${path}.tmp`, JSON.stringify(settings, null, 2));
    await rename(`${path}.tmp`, path);
  };
  last = last.then(write, write);
  return last;
}
