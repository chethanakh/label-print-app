import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { APP_NAME } from "../../src/shared/app-name";
import { _electron, expect, test, type ElectronApplication, type Page } from "@playwright/test";

let app: ElectronApplication;
let page: Page;
let folder: string;
let problems: string[];

test.beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "label-print-e2e-"));
  app = await _electron.launch({ args: ["."], env: { ...process.env, LABEL_APP_USER_DATA: folder } as Record<string, string> });
  page = await app.firstWindow();
  problems = [];
  page.on("pageerror", (e) => problems.push(String(e)));
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  await expect(page.getByLabel("Label preview")).toBeVisible();
});
test.afterEach(async () => {
  await app.close();
  await rm(folder, { recursive: true, force: true });
  expect(problems).toEqual([]);
});

test("starts with the logo and name", async () => {
  expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.getTitle())).toBe(APP_NAME);
  // A fake clock holds the startup screen open, so a slow computer cannot miss it.
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1000);
  await page.reload();
  await expect(page.getByRole("heading", { name: APP_NAME })).toBeVisible();
  const logo = page.getByAltText("Oreka Products");
  await expect.poll(() => logo.evaluate((img) => (img as unknown as { naturalWidth: number }).naturalWidth)).toBe(512);
  await page.screenshot({ path: "test-results/startup.png" });
  await page.clock.runFor(2000);
  await expect(page.getByLabel("Label preview")).toBeVisible();
});

test("prints the Watalappan label to the virtual printer and exports it", async () => {
  await page.screenshot({ path: "test-results/label.png" });
  await expect(page.getByText(/Warning:|Cannot print:/)).toHaveCount(0);
  await page.getByRole("button", { name: "Print to virtual printer" }).click();
  await expect(page.getByRole("status")).toContainText("Saved");
  const [file] = await readdir(join(folder, "virtual-printer"));
  const printed = await readFile(join(folder, "virtual-printer", file!));
  expect(printed.toString("latin1")).toMatch(/^SIZE 50 mm,50 mm\r\n[^]*PRINT 1,1\r\n$/);

  const target = join(folder, "export.prn");
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath });
  }, target);
  await page.getByRole("button", { name: "Export .prn" }).click();
  await expect(page.getByRole("status")).toContainText("export.prn");
  expect((await readFile(target)).equals(printed)).toBe(true);
});

test("sends typed values over the network and remembers them", async () => {
  const chunks: Buffer[] = [];
  const server = createServer((s) => s.on("data", (d) => chunks.push(d)));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const fields = { "MFD (": "2027.02.03", "EXP (": "2027.03.03", Batch: "9001", Barcode: "1234567", Price: "150", Weight: "100g" };
  for (const [name, value] of Object.entries(fields)) await page.getByLabel(name).fill(value);
  await page.screenshot({ path: "test-results/changed.png" });
  await page.getByLabel("Printer address").fill("127.0.0.1");
  await page.getByLabel("Port").fill(String((server.address() as AddressInfo).port));
  await page.getByRole("button", { name: "Print", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Sent to printer");
  await expect.poll(() => Buffer.concat(chunks).toString("latin1")).toMatch(/PRINT 1,1\r\n$/);
  server.close();
  await page.reload();
  await expect(page.getByLabel("Printer address")).toHaveValue("127.0.0.1");
  await expect(page.getByLabel("Batch")).toHaveValue("9001");
});

test("switches labels and keeps the values of each", async () => {
  const pick = page.getByRole("combobox", { name: "Label", exact: true });
  await page.getByLabel("Batch").fill("9001");
  await pick.selectOption("Watalappan (Loku)");
  await expect(page.getByLabel("Price")).toHaveCount(0);
  await expect(page.getByLabel("Barcode")).toHaveValue("4567285");
  await expect(page.getByText(/Warning:|Cannot print:/)).toHaveCount(0);
  await page.screenshot({ path: "test-results/loku.png" });
  await page.getByLabel("Batch").fill("77");
  await page.getByRole("button", { name: "Print to virtual printer" }).click();
  await expect(page.getByRole("status")).toContainText("Saved");
  await page.reload();
  await expect(page.getByLabel("Batch")).toHaveValue("9001");
  await pick.selectOption("Watalappan (Loku)");
  await expect(page.getByLabel("Batch")).toHaveValue("77");
  await pick.selectOption("තැටි (Dates)");
  await expect(page.getByLabel("Batch")).toHaveValue("8126");
  await expect(page.getByLabel("Barcode")).toHaveCount(0);
  await expect(page.getByText(/Warning:|Cannot print:/)).toHaveCount(0);
  await page.screenshot({ path: "test-results/tati.png" });
  await pick.selectOption("තැටි (Price)");
  await expect(page.getByLabel("Price")).toHaveValue("2750");
  await expect(page.getByText(/Warning:|Cannot print:/)).toHaveCount(0);
  await page.screenshot({ path: "test-results/tati-price.png" });
  await page.getByRole("button", { name: "Print to virtual printer" }).click();
  await expect(page.getByRole("status")).toContainText("තැටි _Price_.prn");
});

test("blocks printing while a setting is invalid", async () => {
  await page.getByLabel("Density (0-15)").fill("99");
  const print = page.getByRole("button", { name: "Print", exact: true });
  await expect(print).toBeDisabled();
  await page.getByLabel("Density (0-15)").fill("8");
  await expect(print).toBeEnabled();
  await page.getByLabel("MFD (").fill("7/12/2026");
  await expect(print).toBeDisabled();
});
