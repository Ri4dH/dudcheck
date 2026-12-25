import { download } from "../lib/download.js";
import { parseJson } from "../lib/json-file.js";
import { writeImport, type ImportedStudy } from "../lib/write-import.js";
import type { ArmFacts } from "./arm-facts.js";
import { convertStudy } from "./convert.js";
import { LEADERBOARD_FILE, MANIFEST_FILE, sourceUrl } from "./source.js";

export interface ImportOptions {
  dataDir: string;
  facts: Readonly<Record<string, ArmFacts>>;
  /** For tests. */
  fetch?: typeof globalThis.fetch;
}

/** Downloads the study at its pinned commit and writes its plugin and evidence files. */
export async function importSkillBench(options: ImportOptions): Promise<ImportedStudy> {
  const { dataDir, facts, fetch } = options;
  const [leaderboard, manifest] = await Promise.all(
    [LEADERBOARD_FILE, MANIFEST_FILE].map(async (file) =>
      parseJson(await download(sourceUrl(file), { fetch })),
    ),
  );
  const study = convertStudy({ leaderboard, manifest, facts });
  writeImport(dataDir, study);
  return study;
}
