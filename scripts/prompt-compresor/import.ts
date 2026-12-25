import { download } from "../lib/download.js";
import { writeImport, type ImportedStudy } from "../lib/write-import.js";
import { convertStudy } from "./convert.js";
import type { PluginFacts } from "./plugin-facts.js";
import { parseCsv, parseJsonLines, RUNS_FILE, sourceUrl, SUMMARY_FILE } from "./source.js";

export interface ImportOptions {
  dataDir: string;
  facts: Readonly<Record<string, PluginFacts>>;
  /** For tests. */
  fetch?: typeof globalThis.fetch;
}

/** Downloads the study at its pinned commit and writes its plugin and evidence files. */
export async function importPromptCompresor(options: ImportOptions): Promise<ImportedStudy> {
  const { dataDir, facts, fetch } = options;
  const text = async (file: string) =>
    new TextDecoder("utf-8", { fatal: true }).decode(await download(sourceUrl(file), { fetch }));
  const [summary, runs] = await Promise.all([text(SUMMARY_FILE), text(RUNS_FILE)]);
  const study = convertStudy({ summary: parseCsv(summary), runs: parseJsonLines(runs), facts });
  writeImport(dataDir, study);
  return study;
}
