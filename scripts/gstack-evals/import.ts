import { download } from "../lib/download.js";
import { parseJson } from "../lib/json-file.js";
import { writeImport, type ImportedStudy } from "../lib/write-import.js";
import { convertStudy } from "./convert.js";
import type { PackFacts } from "./pack-facts.js";
import { ANALYSIS_FILE, PINS_FILE, RECORDS_FILE, sourceUrl } from "./source.js";

export interface ImportOptions {
  dataDir: string;
  facts: Readonly<Record<string, PackFacts>>;
  /** For tests. */
  fetch?: typeof globalThis.fetch;
}

/** The study's own files are larger than ours. */
const MAX_SOURCE_BYTES = 1_000_000;

/** One JSON value per line. */
function parseLines(bytes: Uint8Array): unknown[] {
  const lines = new TextDecoder("utf-8", { fatal: true }).decode(bytes).split("\n");
  if (lines.at(-1) === "") lines.pop();
  return lines.map((line) => parseJson(new TextEncoder().encode(line)));
}

/** Downloads the study at its pinned commit and writes its plugin and evidence files. */
export async function importGstackEvals(options: ImportOptions): Promise<ImportedStudy> {
  const { dataDir, facts, fetch } = options;
  const get = (file: string) => download(sourceUrl(file), { fetch });
  const [analysis, pins, records] = await Promise.all([
    get(ANALYSIS_FILE),
    get(PINS_FILE),
    get(RECORDS_FILE),
  ]);
  const study = convertStudy({
    analysis: parseJson(analysis, MAX_SOURCE_BYTES),
    pins: parseJson(pins, MAX_SOURCE_BYTES),
    records: parseLines(records),
    facts,
  });
  writeImport(dataDir, study);
  return study;
}
