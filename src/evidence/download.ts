import type { ClientRequest, IncomingMessage, RequestOptions } from "node:http";
import https from "node:https";

export type DownloadResult =
  | { status: "ok"; bytes: Uint8Array }
  /** `problem` completes "Couldn't download the evidence: " */
  | { status: "failed"; problem: string };

export type Download = (
  url: string,
  limits: { maxBytes: number; timeoutMs: number },
) => Promise<DownloadResult>;

type Get = (
  url: string,
  options: RequestOptions,
  callback: (response: IncomingMessage) => void,
) => ClientRequest;

/**
 * One GET request on one connection, without following redirects. Not `fetch`, because that opens
 * a second connection when a response is dropped partway, and dudcheck promises only one.
 */
export function createDownload(get: Get = https.get): Download {
  return (url, { maxBytes, timeoutMs }) =>
    new Promise((resolve) => {
      const signal = AbortSignal.timeout(timeoutMs);
      const fail = (problem: string) => {
        resolve({ status: "failed", problem });
      };
      const failed = () => {
        fail(signal.aborted ? "it took too long" : "the connection failed");
      };
      const options = { agent: false, headers: { accept: "application/json" }, signal } as const;
      const request = get(url, options, (response) => {
        response.on("error", failed);
        if (response.statusCode !== 200) {
          fail(`the server answered ${String(response.statusCode)}`);
          request.destroy();
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        response.on("data", (chunk: Buffer) => {
          size += chunk.length;
          chunks.push(chunk);
          if (size <= maxBytes) return;
          fail("it is too large");
          request.destroy();
        });
        response.on("end", () => {
          resolve({ status: "ok", bytes: Buffer.concat(chunks) });
        });
      });
      request.on("error", failed);
    });
}
