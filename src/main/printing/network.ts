import { Socket } from "node:net";

/** Sends raw bytes to a printer socket. Never retries, because that could print duplicates. */
export function sendToNetwork(
  host: string,
  port: number,
  data: Buffer,
  timeoutMs = 5000,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = new Socket();
    let connected = false;
    let settled = false;

    const fail = (reason: string) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      reject(
        new Error(
          connected
            ? `${reason} while sending. Part of the job may have printed, so check the printer before trying again.`
            : `Could not connect to ${host}:${port}. ${reason}. Nothing was sent.`,
        ),
      );
    };

    socket.setTimeout(timeoutMs, () => fail("The printer did not respond in time"));
    socket.on("error", (e: NodeJS.ErrnoException) =>
      fail(`Connection error (${e.code ?? e.message})`),
    );
    socket.on("close", () => fail("The connection closed"));
    socket.connect(port, host, () => {
      connected = true;
      // Called once every byte has been handed to the operating system, or with an
      // error if the connection broke first. The "error" event reports that case.
      socket.end(data, (error?: Error | null) => {
        if (error || settled) return;
        settled = true;
        // Some printers keep their side open, so do not hold the socket forever.
        socket.setTimeout(timeoutMs, () => socket.destroy());
        socket.resume();
        resolve();
      });
    });
  });
}
