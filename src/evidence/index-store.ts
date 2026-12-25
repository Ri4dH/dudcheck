import { randomUUID } from "node:crypto";
import { mkdir, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseJson, readJson } from "../discovery/files.js";
import type { Download } from "./download.js";
import { indexSchema, type EvidenceIndex } from "./schemas.js";

/** The only address dudcheck ever contacts. */
export const INDEX_URL = "https://ri4dh.github.io/dudcheck/index.json";

const MAX_INDEX_BYTES = 10 * 1024 * 1024;
const TIMEOUT_MS = 5000;
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const CLOCK_DRIFT_MS = 60_000;

export interface LoadedIndex {
  index: EvidenceIndex;
  source: "cache" | "download" | "bundle";
  /** What the user should know, such as the age of an old copy */
  notices: string[];
}

export interface IndexStore {
  /** `undefined` when there is no usable index anywhere. Never throws. */
  load(opts: { offline: boolean }): Promise<LoadedIndex | undefined>;
}

export interface IndexStoreOptions {
  cacheDir: string;
  /** The copy in the npm package */
  bundledFile: string;
  download: Download;
  now: () => number;
}

/** dudcheck's folder in the operating system's cache folder. */
export function cacheFolder(
  platform: NodeJS.Platform,
  env: Readonly<Record<string, string | undefined>>,
  homeDir: string,
): string {
  const absolute = (folder: string | undefined) =>
    folder !== undefined && path.isAbsolute(folder) ? folder : undefined;
  if (platform === "darwin") return path.join(homeDir, "Library", "Caches", "dudcheck");
  if (platform === "win32") {
    const local = absolute(env["LOCALAPPDATA"]) ?? path.join(homeDir, "AppData", "Local");
    return path.join(local, "dudcheck", "Cache");
  }
  return path.join(absolute(env["XDG_CACHE_HOME"]) ?? path.join(homeDir, ".cache"), "dudcheck");
}

/** See "Index loading" in architecture.md. */
export function createIndexStore(options: IndexStoreOptions): IndexStore {
  const { cacheDir, bundledFile, now } = options;
  const cacheFile = path.join(cacheDir, "index.json");

  return {
    async load({ offline }) {
      const cached = await readCache(cacheFile, now());
      if (cached?.fresh === true) return { index: cached.index, source: "cache", notices: [] };

      const notices: string[] = [];
      if (!offline) {
        const latest = await downloadIndex(options.download);
        if (typeof latest !== "string") {
          if (!(await save(cacheDir, cacheFile, latest.bytes))) {
            notices.push("Couldn't save the evidence, so the next run will download it again.");
          }
          return { index: latest.index, source: "download", notices };
        }
        notices.push(`Couldn't download the latest evidence: ${latest}.`);
      }

      if (cached !== undefined) {
        notices.push(`Using evidence downloaded ${ago(cached.age)}.`);
        return { index: cached.index, source: "cache", notices };
      }
      const bundled = await readIndex(bundledFile);
      if (bundled === undefined) return undefined;
      const age = ago(now() - Date.parse(bundled.generatedAt));
      const date = bundled.generatedAt.slice(0, 10);
      notices.push(`Using the evidence that came with dudcheck, from ${date}, ${age}.`);
      return { index: bundled, source: "bundle", notices };
    },
  };
}

function ago(ms: number): string {
  if (ms < -CLOCK_DRIFT_MS) return "at an unknown time";
  const [size, unit] = ms >= DAY_MS ? [DAY_MS, "day"] : [HOUR_MS, "hour"];
  const count = Math.floor(ms / size);
  if (count < 1) return "less than an hour ago";
  return `${String(count)} ${unit}${count === 1 ? "" : "s"} ago`;
}

async function readIndex(file: string): Promise<EvidenceIndex | undefined> {
  const read = await readJson(file, MAX_INDEX_BYTES);
  return read.status === "ok" ? indexSchema.safeParse(read.value).data : undefined;
}

async function readCache(file: string, now: number) {
  try {
    const age = now - (await stat(file)).mtimeMs;
    const index = await readIndex(file);
    // A date in the future says nothing about the age. Clocks can differ by a moment.
    return index && { index, age, fresh: age > -CLOCK_DRIFT_MS && age < DAY_MS };
  } catch {
    return undefined;
  }
}

/** Gives the reason as text if it fails. */
async function downloadIndex(
  download: Download,
): Promise<{ index: EvidenceIndex; bytes: Uint8Array } | string> {
  const limits = { maxBytes: MAX_INDEX_BYTES, timeoutMs: TIMEOUT_MS };
  const result = await download(INDEX_URL, limits);
  if (result.status === "failed") return result.problem;
  const json = parseJson(result.bytes);
  const index = json.status === "ok" ? indexSchema.safeParse(json.value).data : undefined;
  if (index === undefined) return "it has an unknown format, so try updating dudcheck";
  return { index, bytes: result.bytes };
}

/** Writes to a new file first, so that a reader never sees half of one. */
async function save(folder: string, file: string, bytes: Uint8Array): Promise<boolean> {
  const temporary = path.join(folder, `${randomUUID()}.tmp`);
  try {
    await mkdir(folder, { recursive: true });
    await writeFile(temporary, bytes, { flag: "wx" });
    await rename(temporary, file);
    return true;
  } catch {
    await rm(temporary, { force: true }).catch(() => undefined);
    return false;
  }
}
