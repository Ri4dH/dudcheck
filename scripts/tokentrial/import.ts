import { download } from "../lib/download.js";
import { parseJson } from "../lib/json-file.js";
import { writeImport, type ImportedStudy } from "../lib/write-import.js";
import { convertStudy } from "./convert.js";
import type { ArmFacts } from "./facts.js";
import { RECORDS_FILE, sourceUrl, SUMMARY_FILE } from "./source.js";

export interface ImportOptions {
  dataDir: string;
  facts: ArmFacts;
  /** For tests. */
  fetch?: typeof globalThis.fetch;
}

/** Each line is one JSON value, with the usual size limit per line. */
function parseLines(bytes: Uint8Array): unknown[] {
  const lines = new TextDecoder("utf-8", { fatal: true }).decode(bytes).split("\n");
  return lines.filter((line) => line !== "").map((line) => parseJson(Buffer.from(line)));
}

/** Downloads the study at its pinned commit and writes its plugin and evidence files. */
export async function importTokentrial(options: ImportOptions): Promise<ImportedStudy> {
  const { dataDir, facts, fetch } = options;
  const [summary, records] = await Promise.all([
    download(sourceUrl(SUMMARY_FILE), { fetch }),
    download(sourceUrl(RECORDS_FILE), { fetch }),
  ]);
  const study = convertStudy({ summary: parseJson(summary), records: parseLines(records), facts });
  writeImport(dataDir, study);
  return study;
}
