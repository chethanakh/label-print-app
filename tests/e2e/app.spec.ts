import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { _electron, expect, test, type ElectronApplication, type Page } from "@playwright/test";

const PART = 'BARCODE 518,100,"39",100,0,90,2,5,"P123-4545"\r\n';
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

test("prints the Master Label to the virtual printer and exports it", async () => {
  await page.screenshot({ path: "test-results/master.png" });
  await expect(page.getByText("Warning:")).toHaveCount(0);
  await page.getByRole("button", { name: "Print to virtual printer" }).click();
  await expect(page.getByRole("status")).toContainText("Saved");
  const [file] = await readdir(join(folder, "virtual-printer"));
  const printed = await readFile(join(folder, "virtual-printer", file!));
  expect(printed.toString("latin1")).toContain(PART);

  const target = join(folder, "export.prn");
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = async () => ({ canceled: false, filePath });
  }, target);
  await page.getByRole("button", { name: "Export .prn" }).click();
  await expect(page.getByRole("status")).toContainText("export.prn");
  expect((await readFile(target)).equals(printed)).toBe(true);
});

test("sends the test page over the network and remembers the printer", async () => {
  const chunks: Buffer[] = [];
  const server = createServer((s) => s.on("data", (d) => chunks.push(d)));
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  await page.getByLabel("Label", { exact: true }).selectOption("test");
  await page.screenshot({ path: "test-results/test-page.png" });
  await page.getByLabel("Printer address").fill("127.0.0.1");
  await page.getByLabel("Port").fill(String((server.address() as AddressInfo).port));
  await page.getByRole("button", { name: "Print", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Sent to printer");
  await expect.poll(() => Buffer.concat(chunks).toString("latin1")).toContain('"TEST123"');
  server.close();
  await page.reload();
  await expect(page.getByLabel("Printer address")).toHaveValue("127.0.0.1");
});

test("blocks printing while a setting is invalid", async () => {
  await page.getByLabel("Density (0-15)").fill("99");
  await expect(page.getByRole("button", { name: "Print", exact: true })).toBeDisabled();
});
