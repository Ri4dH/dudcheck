import http from "node:http";
import type { AddressInfo } from "node:net";
import { expect, it, onTestFinished } from "vitest";
import { createDownload, type DownloadResult } from "../../src/evidence/download.js";

/** Downloads from a server on this computer, and counts every connection it gets. */
async function get(
  handler: http.RequestListener,
  limits = { maxBytes: 1000, timeoutMs: 5000 },
): Promise<{ result: DownloadResult; requests: http.IncomingMessage[]; connections: number }> {
  const requests: http.IncomingMessage[] = [];
  let connections = 0;
  const server = http.createServer((request, response) => {
    requests.push(request);
    handler(request, response);
  });
  server.on("connection", () => (connections += 1));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  onTestFinished(() => {
    server.closeAllConnections();
    server.close();
  });
  const { port } = server.address() as AddressInfo;
  const result = await createDownload(http.get)(`http://127.0.0.1:${String(port)}/x`, limits);
  // Node's fetch reconnects shortly after a response is dropped, so give it time to.
  await new Promise((resolve) => setTimeout(resolve, 100));
  return { result, requests, connections };
}

it("downloads with one plain request that says nothing about the user", async () => {
  const { result, requests, connections } = await get((_, response) => {
    response.end("hello");
  });
  expect(result).toEqual({ status: "ok", bytes: Buffer.from("hello") });
  expect(connections).toBe(1);
  expect(requests.map(({ method, url }) => [method, url])).toEqual([["GET", "/x"]]);
  expect(Object.keys(requests[0]?.headers ?? {}).sort()).toEqual(["accept", "connection", "host"]);
});

const endless: http.RequestListener = (_, response) => {
  const timer = setInterval(() => response.write("x".repeat(200)), 1);
  response.on("close", () => {
    clearInterval(timer);
  });
};

it.each<[string, http.RequestListener, string]>([
  ["too much data", endless, "too large"],
  ["an error", (request, response) => { endless(request, response.writeHead(404)); }, "answered 404"],
  [
    "a redirect",
    (_, response) => {
      response.writeHead(302, { location: "/other" }).end();
    },
    "answered 302",
  ],
  ["a cut connection", (_, response) => response.destroy(), "connection failed"],
  [
    "half a file",
    (_, response) => {
      response.writeHead(200, { "content-length": 100 }).write("half", () => response.destroy());
    },
    "connection failed",
  ],
])("stops at %s, after one request and one connection", async (_, handler, problem) => {
  const { result, requests, connections } = await get(handler);
  expect(result).toEqual({ status: "failed", problem: expect.stringContaining(problem) as string });
  expect([requests.length, connections]).toEqual([1, 1]);
});

it("gives up after the time limit, even while data arrives", async () => {
  const { result } = await get(endless, { maxBytes: 1e9, timeoutMs: 100 });
  expect(result).toMatchObject({ status: "failed", problem: "it took too long" });
});
