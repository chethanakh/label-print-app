import type { Printer } from "../../core/model";
import { generateTspl } from "../../core/tspl";
import { checkStock } from "../../core/validate";
import type { PrintRequest } from "../../shared/ipc";
import { sendToNetwork } from "./network";
import { loadWinspool, sendToSpooler } from "./spooler";

export function buildJob(request: PrintRequest): Buffer {
  const blocked = checkStock(request.stock, request.printer)[0];
  if (blocked) throw new Error(blocked.message);
  return generateTspl(request.stock, request.printer, request.rows);
}

const queues = new Map<string, Promise<unknown>>();

/** Runs jobs for the same printer one after another. */
export function enqueue<T>(key: string, job: () => Promise<T>): Promise<T> {
  const run = (queues.get(key) ?? Promise.resolve()).then(job, job);
  queues.set(key, run);
  const forget = () => {
    if (queues.get(key) === run) queues.delete(key);
  };
  run.then(forget, forget);
  return run;
}

export async function sendToPrinter(printer: Printer, jobName: string, data: Buffer) {
  const c = printer.connection;
  if (c.type === "network") {
    const host = c.host.trim();
    if (!host) throw new Error("Enter the printer's network address first");
    return enqueue(`network:${host}:${c.port}`, () => sendToNetwork(host, c.port, data));
  }
  if (!c.printerName) throw new Error("Choose a Windows printer first");
  return enqueue(`spooler:${c.printerName}`, async () =>
    sendToSpooler(await loadWinspool(), c.printerName, jobName, data),
  );
}
