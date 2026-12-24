import type { Entry } from "./ipc";

/** Per label. Keeps the settings file from growing without end. */
export const MAX_ENTRIES = 1000;

/** Puts the entry first. An older entry with the same values is replaced, not repeated. */
export function addEntry(entries: Entry[], entry: Entry): Entry[] {
  const keys = Object.keys(entry.values);
  const same = (e: Entry) =>
    Object.keys(e.values).length === keys.length && keys.every((k) => e.values[k] === entry.values[k]);
  return [entry, ...entries.filter((e) => !same(e))].slice(0, MAX_ENTRIES);
}
