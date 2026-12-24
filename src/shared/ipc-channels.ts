import type { Api } from "./ipc";

// Separate from ipc.ts so the sandboxed preload does not bundle Zod.
export const CHANNELS = {
  getSettings: "settings:get",
  saveSettings: "settings:save",
  listSystemPrinters: "printers:list",
  print: "print:send",
  printVirtual: "print:virtual",
  exportPrn: "print:export",
  openVirtualFolder: "print:open-virtual-folder",
} as const satisfies Record<keyof Api, string>;
