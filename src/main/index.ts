import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { app, BrowserWindow, dialog, ipcMain, shell } from "electron";
import icon from "../../resources/icon.png?asset";
import { APP_NAME } from "../shared/app-name";
import { PrintRequestSchema, SettingsSchema, type JobResult } from "../shared/ipc";
import { CHANNELS } from "../shared/ipc-channels";
import { buildJob, sendToPrinter } from "./printing/jobs";
import { safeFileName, writeVirtual } from "./printing/virtual";
import { readSettings, writeSettings } from "./settings";

// Electron names the settings folder after the app, so fix the folder before renaming the app.
// The variable lets the end-to-end tests run without touching real settings.
app.setPath("userData", process.env.LABEL_APP_USER_DATA || join(app.getPath("appData"), "label-print-app"));
app.setName(APP_NAME);

const settingsPath = () => join(app.getPath("userData"), "settings.json");
const virtualFolder = () => join(app.getPath("userData"), "virtual-printer");

const attempt = async (job: () => Promise<JobResult>): Promise<JobResult> => {
  try {
    return await job();
  } catch (e) {
    return { state: "failed", error: e instanceof Error ? e.message : String(e) };
  }
};

function registerIpc(window: BrowserWindow) {
  ipcMain.handle(CHANNELS.getSettings, () => readSettings(settingsPath()));
  ipcMain.handle(CHANNELS.saveSettings, (_, payload: unknown) =>
    writeSettings(settingsPath(), SettingsSchema.parse(payload)),
  );
  ipcMain.handle(CHANNELS.listSystemPrinters, async () =>
    (await window.webContents.getPrintersAsync()).map((p) => p.name),
  );
  ipcMain.handle(CHANNELS.print, (_, payload: unknown) =>
    attempt(async () => {
      const request = PrintRequestSchema.parse(payload);
      const data = buildJob(request);
      await sendToPrinter(request.printer, request.jobName, data);
      return { state: "sent", bytes: data.length };
    }),
  );
  ipcMain.handle(CHANNELS.printVirtual, (_, payload: unknown) =>
    attempt(async () => {
      const request = PrintRequestSchema.parse(payload);
      const data = buildJob(request);
      const path = await writeVirtual(virtualFolder(), request.jobName, data);
      return { state: "sent", bytes: data.length, path };
    }),
  );
  ipcMain.handle(CHANNELS.exportPrn, (_, payload: unknown) =>
    attempt(async () => {
      const request = PrintRequestSchema.parse(payload);
      const data = buildJob(request);
      const { canceled, filePath } = await dialog.showSaveDialog(window, {
        defaultPath: `${safeFileName(request.jobName)}.prn`,
        filters: [{ name: "TSPL print file", extensions: ["prn"] }],
      });
      if (canceled || !filePath) return { state: "cancelled" };
      await writeFile(filePath, data);
      return { state: "sent", bytes: data.length, path: filePath };
    }),
  );
  ipcMain.handle(CHANNELS.openVirtualFolder, async () => {
    await mkdir(virtualFolder(), { recursive: true });
    const error = await shell.openPath(virtualFolder());
    if (error) throw new Error(error);
  });
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 600,
    title: APP_NAME,
    icon,
    backgroundColor: "#f1f5f9",
    webPreferences: {
      preload: join(__dirname, "../preload/index.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  // Keep APP_NAME as the title instead of taking one from the page.
  window.on("page-title-updated", (event) => event.preventDefault());
  app.dock?.setIcon(icon);
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event) => event.preventDefault());
  registerIpc(window);
  if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL)
    void window.loadURL(process.env.ELECTRON_RENDERER_URL);
  else void window.loadFile(join(__dirname, "../renderer/index.html"));
}

app.on("window-all-closed", () => app.quit());
void app.whenReady().then(createWindow);
