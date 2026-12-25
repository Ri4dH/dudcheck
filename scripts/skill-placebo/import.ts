import { download } from "../lib/download.js";
import { parseJson } from "../lib/json-file.js";
import { writeImport } from "../lib/write-import.js";
import { convertStudy, type ConvertedStudy } from "./convert.js";
import type { PluginFacts } from "./plugin-facts.js";
import { LOCK_FILE, RESULTS_FILE, sourceUrl } from "./source.js";

export interface ImportOptions {
  dataDir: string;
  facts: Readonly<Record<string, PluginFacts>>;
  /** For tests. */
  fetch?: typeof globalThis.fetch;
}

/** Downloads the study at its pinned commit and writes its plugin and evidence files. */
export async function importSkillPlacebo(options: ImportOptions): Promise<ConvertedStudy> {
  const { dataDir, facts, fetch } = options;
  const [results, lock] = await Promise.all(
    [RESULTS_FILE, LOCK_FILE].map(async (file) =>
      parseJson(await download(sourceUrl(file), { fetch })),
    ),
  );
  const study = convertStudy({ results, lock, facts });
  writeImport(dataDir, study);
  return study;
}
