import { describe, expect, it, vi } from "vitest";
import { download } from "../../scripts/lib/download.js";

const URL_OK = "https://example.com/file.json";

describe("download", () => {
  it("returns the bytes, refusing redirects and setting a time limit", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(() => Promise.resolve(new Response("hello")));
    const body = await download(URL_OK, { fetch });

    expect(new TextDecoder().decode(body)).toBe("hello");
    const init = fetch.mock.calls[0]?.[1];
    expect(init?.redirect).toBe("error");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("refuses anything but https without connecting", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    await expect(download("http://example.com/a", { fetch })).rejects.toThrow(/https/);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("stops at the size limit", async () => {
    const fetch = () => Promise.resolve(new Response("123456"));
    await expect(download(URL_OK, { fetch, maxBytes: 5 })).rejects.toThrow(/over 5 bytes/);
    await expect(download(URL_OK, { fetch, maxBytes: 6 })).resolves.toHaveLength(6);
  });

  it("names the URL when the server answers with an error", async () => {
    const fetch = () => Promise.resolve(new Response("no", { status: 404 }));
    await expect(download(URL_OK, { fetch })).rejects.toThrow(`${URL_OK}: HTTP 404`);
  });

  it("gives up when the time limit passes", async () => {
    const fetch: typeof globalThis.fetch = (_url, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new Error("timed out"));
        });
      });
    await expect(download(URL_OK, { fetch, timeoutMs: 5 })).rejects.toThrow(/timed out/);
  });
});
