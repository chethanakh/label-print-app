import { contextBridge, ipcRenderer } from "electron";
import type { Api } from "../shared/ipc";
import { CHANNELS } from "../shared/ipc-channels";

const api: Api = {
  getSettings: () => ipcRenderer.invoke(CHANNELS.getSettings),
  saveSettings: (settings) => ipcRenderer.invoke(CHANNELS.saveSettings, settings),
  listSystemPrinters: () => ipcRenderer.invoke(CHANNELS.listSystemPrinters),
  print: (request) => ipcRenderer.invoke(CHANNELS.print, request),
  printVirtual: (request) => ipcRenderer.invoke(CHANNELS.printVirtual, request),
  exportPrn: (request) => ipcRenderer.invoke(CHANNELS.exportPrn, request),
  openVirtualFolder: () => ipcRenderer.invoke(CHANNELS.openVirtualFolder),
};

contextBridge.exposeInMainWorld("api", api);
