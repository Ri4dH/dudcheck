import { mkdirSync, readdirSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { Download, DownloadResult } from "../../src/evidence/download.js";
import { cacheFolder, createIndexStore, INDEX_URL } from "../../src/evidence/index-store.js";
import { evidenceExample, pluginExample } from "../fixtures/examples.js";
import { tempDir } from "../scripts/fixtures/temp-dir.js";

const NOW = Date.parse("2027-01-10T12:00:00Z");
const HOUR = 3_600_000;
const index = (generatedAt = "2027-01-01T00:00:00Z") => ({
  schemaVersion: 1,
  generatedAt,
  dataCommit: "a".repeat(40),
  plugins: [pluginExample()],
  evidence: [evidenceExample()],
});

const ok = (text: string): DownloadResult => ({ status: "ok", bytes: Buffer.from(text) });

function setup({ respond = () => ok(JSON.stringify(index())), bundled = false } = {}) {
  const dir = tempDir();
  const cacheDir = path.join(dir, "cache");
  const bundledFile = path.join(dir, "bundled.json");
  if (bundled) writeFileSync(bundledFile, JSON.stringify(index("2026-12-31T00:00:00Z")));
  const calls: Parameters<Download>[] = [];
  const store = createIndexStore({
    cacheDir,
    bundledFile,
    now: () => NOW,
    download: (...args) => {
      calls.push(args);
      return Promise.resolve(respond());
    },
  });
  const cache = (content: string, ageHours: number) => {
    mkdirSync(cacheDir, { recursive: true });
    const file = path.join(cacheDir, "index.json");
    writeFileSync(file, content);
    const time = new Date(NOW - ageHours * HOUR);
    utimesSync(file, time, time);
  };
  return { store, calls, cacheDir, cache };
}
const fail = (): DownloadResult => ({ status: "failed", problem: "made-up problem" });

describe("index store", () => {
  it("downloads once, sends nothing about the user, and saves the result", async () => {
    const { store, calls, cacheDir } = setup();
    const loaded = await store.load({ offline: false });
    expect(loaded).toMatchObject({ source: "download", notices: [] });
    expect(calls).toEqual([[INDEX_URL, { maxBytes: 10 * 1024 * 1024, timeoutMs: 5000 }]]);
    expect(INDEX_URL).toMatch(/^https:\/\/[^?#]+$/);
    expect(readdirSync(cacheDir)).toEqual(["index.json"]);
    expect(JSON.parse(readFileSync(path.join(cacheDir, "index.json"), "utf8"))).toEqual(index());
  });

  it("uses a cache under 24 hours old without a request", async () => {
    const { store, calls, cache } = setup();
    cache(JSON.stringify(index()), 23);
    expect(await store.load({ offline: false })).toMatchObject({ source: "cache", notices: [] });
    expect(calls).toHaveLength(0);
  });

  it.each([24, 200, -5])("downloads when the cache is %i hours old", async (age) => {
    const { store, calls, cache } = setup();
    cache(JSON.stringify(index()), age);
    expect(await store.load({ offline: false })).toMatchObject({ source: "download" });
    expect(calls).toHaveLength(1);
  });

  it("falls back to the old cache, and says how old it is", async () => {
    const { store, cache } = setup({ respond: fail, bundled: true });
    cache(JSON.stringify(index()), 72);
    const loaded = await store.load({ offline: false });
    expect(loaded?.source).toBe("cache");
    expect(loaded?.notices.join()).toContain("3 days");
    expect(loaded?.notices.join()).toContain("made-up problem");
  });

  it("then falls back to the bundled copy, and says how old it is", async () => {
    const { store, cache } = setup({ respond: fail, bundled: true });
    cache("{broken", 1);
    const loaded = await store.load({ offline: false });
    expect(loaded?.source).toBe("bundle");
    expect(loaded?.notices.join()).toContain("2026-12-31, 10 days ago");
  });

  it("offline: makes no request, whatever the age of the cache", async () => {
    const { store, calls, cache } = setup({ bundled: true });
    expect(await store.load({ offline: true })).toMatchObject({ source: "bundle" });
    cache(JSON.stringify(index()), 1000);
    expect(await store.load({ offline: true })).toMatchObject({ source: "cache" });
    expect(calls).toHaveLength(0);
  });

  it("doesn't invent an age for a cache from the future", async () => {
    const { store, cache } = setup();
    cache(JSON.stringify(index()), -240);
    const loaded = await store.load({ offline: true });
    expect(loaded?.notices.join()).toContain("at an unknown time");
  });

  it("gives nothing when there is no index at all", async () => {
    expect(await setup().store.load({ offline: true })).toBeUndefined();
    expect(await setup({ respond: fail }).store.load({ offline: false })).toBeUndefined();
  });

  it.each([
    ["text that isn't JSON", () => ok("<html>")],
    ["the wrong shape", () => ok("{}")],
    [
      "hidden characters",
      () => {
        const bad = index();
        bad.evidence[0]?.notes.push("made\ufffeup");
        return ok(JSON.stringify(bad));
      },
    ],
  ])("refuses %s, and doesn't save it", async (_, respond) => {
    const { store, cacheDir } = setup({ respond, bundled: true });
    expect(await store.load({ offline: false })).toMatchObject({ source: "bundle" });
    expect(() => readdirSync(cacheDir)).toThrow();
  });

  it("still works when the cache folder can't be written", async () => {
    const { store, cacheDir } = setup();
    writeFileSync(cacheDir, "a file is in the way");
    const loaded = await store.load({ offline: false });
    expect(loaded?.source).toBe("download");
    expect(loaded?.notices).toHaveLength(1);
  });
});

describe("cacheFolder", () => {
  const home = path.resolve("/home/me");
  const other = path.resolve("/other");
  it.each([
    ["darwin", {}, path.join(home, "Library", "Caches", "dudcheck")],
    ["linux", {}, path.join(home, ".cache", "dudcheck")],
    ["linux", { XDG_CACHE_HOME: other }, path.join(other, "dudcheck")],
    ["linux", { XDG_CACHE_HOME: "relative" }, path.join(home, ".cache", "dudcheck")],
    ["win32", { LOCALAPPDATA: other }, path.join(other, "dudcheck", "Cache")],
    ["win32", {}, path.join(home, "AppData", "Local", "dudcheck", "Cache")],
  ] as const)("%s %j", (platform, env, expected) => {
    expect(cacheFolder(platform, env, home)).toBe(expected);
  });
});
