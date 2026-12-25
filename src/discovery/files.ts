import { constants, type Dirent } from "node:fs";
import { open, opendir, realpath, stat } from "node:fs/promises";
import { isInside } from "./text.js";

const MAX_JSON_BYTES = 5 * 1024 * 1024;
const MAX_JSON_NESTING = 64;
const MAX_FOLDER_ENTRIES = 2000;

/** `problem` completes "Couldn't read <path>: " and says what to do. */
export type Outcome<T> =
  | { status: "ok"; value: T }
  | { status: "missing" }
  | { status: "bad"; problem: string };

const bad = (problem: string) => ({ status: "bad", problem }) as const;

function fromError(error: unknown): { status: "missing" } | { status: "bad"; problem: string } {
  const code = error instanceof Error && "code" in error ? error.code : undefined;
  if (code === "ENOENT" || code === "ENOTDIR") return { status: "missing" };
  if (code === "EACCES" || code === "EPERM") {
    return bad("permission denied. Check that you can read it.");
  }
  return bad(`reading failed (${typeof code === "string" ? code : "unknown error"}). Try again.`);
}

/** Reads a regular file of at most `maxBytes`. Never opens a device or waits on a pipe. */
export async function readRegularFile(file: string, maxBytes: number): Promise<Outcome<Buffer>> {
  const notAFile = bad("it isn't a regular file. Replace it with one, or remove it.");
  const limit = `${String(maxBytes / 1024 / 1024)} MB`;
  const tooLarge = bad(`it is larger than ${limit}, so it was skipped.`);
  try {
    if (!(await stat(file)).isFile()) return notAFile;
    // The file can change after the check, so don't block on opening, and check again.
    // O_NONBLOCK is undefined on Windows.
    const nonBlocking = (constants.O_NONBLOCK as number | undefined) ?? 0;
    const handle = await open(file, constants.O_RDONLY | nonBlocking);
    try {
      const info = await handle.stat();
      if (!info.isFile()) return notAFile;
      if (info.size > maxBytes) return tooLarge;
      const buffer = Buffer.alloc(info.size + 1);
      let length = 0;
      while (length < buffer.length) {
        const { bytesRead } = await handle.read(buffer, length, buffer.length - length, null);
        if (bytesRead === 0) return { status: "ok", value: buffer.subarray(0, length) };
        length += bytesRead;
      }
      return bad("it changed while being read. Try again.");
    } finally {
      await handle.close();
    }
  } catch (error) {
    return fromError(error);
  }
}

/** Depth of the deepest array or object in JSON text. */
function nestingDepth(json: string): number {
  let depth = 0;
  let deepest = 0;
  let inString = false;
  for (let index = 0; index < json.length; index += 1) {
    const character = json[index];
    if (inString) {
      if (character === "\\") index += 1;
      else if (character === '"') inString = false;
    } else if (character === '"') inString = true;
    else if (character === "{" || character === "[") deepest = Math.max(deepest, (depth += 1));
    else if (character === "}" || character === "]") depth -= 1;
  }
  return deepest;
}

export async function readJson(
  file: string,
  maxBytes = MAX_JSON_BYTES,
): Promise<Outcome<unknown>> {
  const read = await readRegularFile(file, maxBytes);
  return read.status === "ok" ? parseJson(read.value) : read;
}

/** Never passes on an error from `JSON.parse`, because it can quote the file. */
export function parseJson(bytes: Uint8Array): Exclude<Outcome<unknown>, { status: "missing" }> {
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    if (nestingDepth(text) > MAX_JSON_NESTING) {
      return bad("it is nested too deeply, so it was skipped.");
    }
    return { status: "ok", value: JSON.parse(text) };
  } catch {
    return bad("it isn't valid JSON. Repair or restore it, then run dudcheck again.");
  }
}

/** Entries of a folder, sorted by name. */
export async function listFolder(
  folder: string,
): Promise<Outcome<{ entries: Dirent[]; truncated: boolean }>> {
  try {
    const entries: Dirent[] = [];
    // Leaving the loop closes the folder.
    for await (const entry of await opendir(folder)) {
      if (entries.length === MAX_FOLDER_ENTRIES) {
        return { status: "ok", value: { entries: entries.sort(byName), truncated: true } };
      }
      entries.push(entry);
    }
    return { status: "ok", value: { entries: entries.sort(byName), truncated: false } };
  } catch (error) {
    return fromError(error);
  }
}

const byName = (a: Dirent, b: Dirent) => (a.name < b.name ? -1 : 1);

export async function resolveLinks(target: string): Promise<Outcome<string>> {
  try {
    return { status: "ok", value: await realpath(target) };
  } catch (error) {
    return fromError(error);
  }
}

/**
 * The real path of `target`, only if it is inside `folder` once links are resolved.
 * A path that is outside as written is never touched, because looking at a network path
 * can contact another computer.
 */
export async function resolveInside(
  folder: string,
  target: string,
): Promise<Outcome<string> | { status: "outside" }> {
  const realFolder = await resolveLinks(folder);
  if (realFolder.status !== "ok") return realFolder;
  if (!isInside(folder, target) && !isInside(realFolder.value, target)) {
    return { status: "outside" };
  }
  const real = await resolveLinks(target);
  if (real.status !== "ok") return real;
  return isInside(realFolder.value, real.value) ? real : { status: "outside" };
}
