/** The few winspool.drv calls we need, so the call order can be tested without Windows. */
export type Winspool = {
  open(printerName: string): unknown;
  startDoc(handle: unknown, docName: string): boolean;
  startPage(handle: unknown): boolean;
  /** Returns the number of bytes written, or null on failure. */
  write(handle: unknown, data: Buffer): number | null;
  endPage(handle: unknown): boolean;
  endDoc(handle: unknown): boolean;
  close(handle: unknown): boolean;
  lastError(): number;
};

/** Sends raw bytes through the Windows spooler, closing everything even after an error. */
export function sendToSpooler(api: Winspool, printerName: string, docName: string, data: Buffer) {
  const check = (ok: unknown, step: string) => {
    if (!ok) throw new Error(`Windows printing failed at ${step} (error ${api.lastError()})`);
  };
  const handle = api.open(printerName);
  check(handle, `OpenPrinter for "${printerName}"`);
  try {
    check(api.startDoc(handle, docName), "StartDocPrinter");
    let docOpen = true;
    try {
      check(api.startPage(handle), "StartPagePrinter");
      let pageOpen = true;
      try {
        for (let sent = 0; sent < data.length; ) {
          const written = api.write(handle, data.subarray(sent));
          check(written, "WritePrinter");
          sent += written!;
        }
        pageOpen = false;
        check(api.endPage(handle), "EndPagePrinter");
      } finally {
        if (pageOpen) api.endPage(handle);
      }
      docOpen = false;
      check(api.endDoc(handle), "EndDocPrinter");
    } finally {
      if (docOpen) api.endDoc(handle);
    }
  } finally {
    api.close(handle);
  }
}

let cached: Winspool | undefined;

/** Loads winspool.drv on first use, so the app still runs on other systems. */
export async function loadWinspool(): Promise<Winspool> {
  if (process.platform !== "win32")
    throw new Error("USB printing works only on Windows. Use a network or virtual printer here.");
  if (cached) return cached;
  const { default: koffi } = await import("koffi");
  const spool = koffi.load("winspool.drv");
  const kernel = koffi.load("kernel32.dll");
  koffi.pointer("SPOOL_HANDLE", koffi.opaque());
  koffi.struct("DOC_INFO_1W", {
    pDocName: "str16",
    pOutputFile: "str16",
    pDatatype: "str16",
  });
  const OpenPrinter = spool.func(
    "int __stdcall OpenPrinterW(str16 name, _Out_ SPOOL_HANDLE *handle, void *defaults)",
  );
  const StartDocPrinter = spool.func(
    "uint32_t __stdcall StartDocPrinterW(SPOOL_HANDLE handle, uint32_t level, DOC_INFO_1W *info)",
  );
  const StartPagePrinter = spool.func("int __stdcall StartPagePrinter(SPOOL_HANDLE handle)");
  const WritePrinter = spool.func(
    "int __stdcall WritePrinter(SPOOL_HANDLE handle, const void *data, uint32_t size, _Out_ uint32_t *written)",
  );
  const EndPagePrinter = spool.func("int __stdcall EndPagePrinter(SPOOL_HANDLE handle)");
  const EndDocPrinter = spool.func("int __stdcall EndDocPrinter(SPOOL_HANDLE handle)");
  const ClosePrinter = spool.func("int __stdcall ClosePrinter(SPOOL_HANDLE handle)");
  const GetLastError = kernel.func("uint32_t __stdcall GetLastError()");

  cached = {
    open(name) {
      const out: unknown[] = [null];
      return OpenPrinter(name, out, null) ? out[0] : null;
    },
    startDoc: (handle, docName) =>
      StartDocPrinter(handle, 1, { pDocName: docName, pOutputFile: null, pDatatype: "RAW" }) !== 0,
    startPage: (handle) => StartPagePrinter(handle) !== 0,
    write(handle, data) {
      const written = [0];
      return WritePrinter(handle, data, data.length, written) ? written[0]! : null;
    },
    endPage: (handle) => EndPagePrinter(handle) !== 0,
    endDoc: (handle) => EndDocPrinter(handle) !== 0,
    close: (handle) => ClosePrinter(handle) !== 0,
    lastError: () => GetLastError(),
  };
  return cached;
}
