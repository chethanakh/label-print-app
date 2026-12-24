import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer, type AddressInfo, type Server, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildLabel } from "../../src/core/build";
import { DEFAULT_PRINTER } from "../../src/core/seeds";
import { buildJob, enqueue, sendToPrinter } from "../../src/main/printing/jobs";
import { sendToNetwork } from "../../src/main/printing/network";
import { sendToSpooler, type Winspool } from "../../src/main/printing/spooler";
import { writeVirtual } from "../../src/main/printing/virtual";
import { readSettings, writeSettings } from "../../src/main/settings";
import { addEntry } from "../../src/shared/history";
import { PrintRequestSchema } from "../../src/shared/ipc";
import { fakeText, masterLabel, printer, stock4x6 } from "../helpers";

const cleanups: (() => unknown)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

const request = PrintRequestSchema.parse({
  jobName: "Master Label",
  printer,
  stock: stock4x6,
  rows: [{ ops: buildLabel(masterLabel, stock4x6, printer, fakeText).ops, copies: 2 }],
});

async function listen(onSocket: (socket: Socket) => void): Promise<number> {
  const sockets = new Set<Socket>();
  const server: Server = createServer({ allowHalfOpen: true }, (s) => {
    sockets.add(s);
    s.on("error", () => {});
    onSocket(s);
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  cleanups.push(() => {
    sockets.forEach((s) => s.destroy());
    return new Promise((done) => server.close(done));
  });
  return (server.address() as AddressInfo).port;
}

const tempFolder = async () => {
  const folder = await mkdtemp(join(tmpdir(), "label-print-"));
  cleanups.push(() => rm(folder, { recursive: true }));
  return folder;
};

describe("network printing", () => {
  it("delivers exactly the expected bytes", async () => {
    const chunks: Buffer[] = [];
    let received!: () => void;
    const done = new Promise<void>((r) => (received = r));
    const port = await listen((s) => {
      s.on("data", (d) => chunks.push(d));
      s.on("end", received); // Keeps its own side open, like some printers do.
    });
    const data = buildJob(request);
    await sendToPrinter(
      { ...printer, connection: { type: "network", host: "127.0.0.1", port } },
      "job",
      data,
    );
    await done;
    expect(Buffer.concat(chunks).equals(data)).toBe(true);
    expect(data.toString("latin1").endsWith("PRINT 1,2\r\n")).toBe(true);
  });

  it("says that nothing was sent when it cannot connect", async () => {
    const port = await listen(() => {});
    await cleanups.pop()!();
    await expect(sendToNetwork("127.0.0.1", port, Buffer.from("x"))).rejects.toThrow("Nothing was sent");
  });

  it("warns about partial printing when the connection stalls or drops", async () => {
    const big = Buffer.alloc(64 * 1024 * 1024);
    const stalled = await listen((s) => s.pause());
    await expect(sendToNetwork("127.0.0.1", stalled, big, 200)).rejects.toThrow("may have printed");
    const dropped = await listen((s) => s.once("data", () => s.resetAndDestroy()));
    await expect(sendToNetwork("127.0.0.1", dropped, big)).rejects.toThrow("may have printed");
  });

  it("asks for an address", async () => {
    await expect(sendToPrinter(printer, "job", Buffer.from("x"))).rejects.toThrow("address");
  });
});

it("runs one job at a time per printer, and carries on after a failure", async () => {
  const log: string[] = [];
  const job = (name: string, fail = false) => async () => {
    log.push(`${name} start`);
    await new Promise((r) => setTimeout(r, 5));
    log.push(`${name} end`);
    if (fail) throw new Error(name);
  };
  const results = await Promise.allSettled([enqueue("p", job("a", true)), enqueue("p", job("b"))]);
  expect(log).toEqual(["a start", "a end", "b start", "b end"]);
  expect(results.map((r) => r.status)).toEqual(["rejected", "fulfilled"]);
});

describe("Windows spooler", () => {
  const fake = (failAt = "") => {
    const calls: string[] = [];
    const written: Buffer[] = [];
    const step = (name: string) => {
      calls.push(name);
      return name !== failAt;
    };
    const api: Winspool = {
      open: () => (step("open") ? {} : null),
      startDoc: () => step("startDoc"),
      startPage: () => step("startPage"),
      write: (_, data) => {
        if (!step("write")) return null;
        written.push(Buffer.from(data.subarray(0, 4)));
        return Math.min(4, data.length);
      },
      endPage: () => step("endPage"),
      endDoc: () => step("endDoc"),
      close: () => step("close"),
      lastError: () => 5,
    };
    return { api, calls, written };
  };

  it("writes everything, even in pieces", () => {
    const { api, calls, written } = fake();
    sendToSpooler(api, "P", "D", Buffer.from("123456"));
    expect(Buffer.concat(written).toString()).toBe("123456");
    expect(calls).toEqual(["open", "startDoc", "startPage", "write", "write", "endPage", "endDoc", "close"]);
  });

  it.each([
    ["open", ["open"]],
    ["startDoc", ["open", "startDoc", "close"]],
    ["startPage", ["open", "startDoc", "startPage", "endDoc", "close"]],
    ["write", ["open", "startDoc", "startPage", "write", "endPage", "endDoc", "close"]],
    ["endPage", ["open", "startDoc", "startPage", "write", "endPage", "endDoc", "close"]],
  ])("closes what it opened when %s fails", (failAt, expected) => {
    const { api, calls } = fake(failAt);
    expect(() => sendToSpooler(api, "P", "D", Buffer.from("1234"))).toThrow("error 5");
    expect(calls).toEqual(expected);
  });
});

it("writes the exact bytes to the virtual printer without overwriting", async () => {
  const folder = await tempFolder();
  const data = buildJob(request);
  const first = await writeVirtual(folder, "../evil/name", data);
  const second = await writeVirtual(folder, "../evil/name", data);
  expect(first).not.toBe(second);
  expect(first.startsWith(folder)).toBe(true);
  expect((await readFile(first)).equals(data)).toBe(true);
});

it("saves settings and falls back to defaults", async () => {
  const path = join(await tempFolder(), "a", "settings.json");
  expect(await readSettings(path)).toEqual({ printer: DEFAULT_PRINTER, values: {}, history: {} });
  const changed = { printer: { ...printer, density: 12 }, values: { a: { MFD: "2026.12.07" } },
    history: { a: [{ usedAt: "2026-12-07T08:00:00.000Z", values: { MFD: "2026.12.07" } }] } };
  await writeSettings(path, changed);
  expect(await readSettings(path)).toEqual(changed);
});

it("reads settings saved before history existed", async () => {
  const path = join(await tempFolder(), "settings.json");
  await writeFile(path, JSON.stringify({ printer, values: { a: { MFD: "2026.12.07" } } }));
  expect(await readSettings(path)).toEqual({ printer, values: { a: { MFD: "2026.12.07" } }, history: {} });
});

it("keeps a copy of settings it cannot read", async () => {
  const path = join(await tempFolder(), "settings.json");
  await writeFile(path, "{broken");
  vi.spyOn(console, "error").mockImplementationOnce(() => {});
  expect((await readSettings(path)).printer).toEqual(DEFAULT_PRINTER);
  expect(await readFile(`${path}.unreadable`, "utf8")).toBe("{broken");
});

it("puts the newest entry first without repeating equal values", () => {
  const entry = (n: number, BATCH: string) => ({ usedAt: new Date(n).toISOString(), values: { BATCH } });
  const entries = [entry(2, "b"), entry(1, "a")];
  expect(addEntry(entries, entry(3, "a"))).toEqual([entry(3, "a"), entry(2, "b")]);
  expect(addEntry(entries, entry(3, "c"))).toHaveLength(3);
});

describe("IPC validation", () => {
  const withOp = (op: object) => ({ ...request, rows: [{ copies: 1, ops: [op] }] });
  const box = { x: 0, y: 0, w: 2, h: 2 };
  it.each([
    ["fractional dots", withOp({ kind: "bar", ...box, x: 0.5 })],
    ["a bitmap of the wrong size", withOp({ kind: "bitmap", ...box, pixels: new Uint8Array(3) })],
    ["a command hidden in a barcode", withOp({ kind: "code39", ...box, narrow: 2, wide: 5, rotation: 0, value: 'A"\r\nCLS' })],
    ["zero copies", { ...request, rows: [{ ops: [], copies: 0 }] }],
  ])("rejects %s", (_, payload) => {
    expect(PrintRequestSchema.safeParse(payload).success).toBe(false);
  });
});
