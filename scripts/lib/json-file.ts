/** Far above any real data file, and small enough to review. */
export const MAX_FILE_BYTES = 100_000;

/** Orders text by character code, so the result doesn't depend on the computer's locale. */
export function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function formatJson(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function countKeys(value: unknown): number {
  if (typeof value !== "object" || value === null) return 0;
  const children: unknown[] = Object.values(value);
  return children.reduce<number>(
    (total, child) => total + countKeys(child),
    Array.isArray(value) ? 0 : children.length,
  );
}

/**
 * `JSON.parse` silently keeps the last of two equal keys, so a reviewer could read one number while
 * the index gets another. In valid JSON, a string followed by a colon is always a key.
 */
function hasRepeatedKey(json: string, parsed: unknown): boolean {
  const strings = json.matchAll(/"(?:[^"\\]|\\.)*"\s*(:?)/g);
  const keys = [...strings].filter(([, colon]) => colon === ":").length;
  return keys !== countKeys(parsed);
}

/**
 * Reads one JSON file. Errors say what is wrong, for use after the file's name. Importers can raise
 * the limit for a study's own files.
 */
export function parseJson(bytes: Uint8Array, maxBytes = MAX_FILE_BYTES): unknown {
  if (bytes.byteLength > maxBytes) {
    throw new Error(`is too large: the limit is ${String(maxBytes)} bytes`);
  }
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new Error("isn't valid UTF-8");
  }
  if (text.startsWith("\ufeff")) throw new Error("starts with a byte order mark; remove it");

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error(`isn't valid JSON: ${error instanceof Error ? error.message : String(error)}`, {
      cause: error,
    });
  }
  if (hasRepeatedKey(text, parsed)) throw new Error("has the same key twice in one object");
  return parsed;
}
