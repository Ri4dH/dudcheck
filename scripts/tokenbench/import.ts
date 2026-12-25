import { download } from "../lib/download.js";
import { parseJson } from "../lib/json-file.js";
import { writeImport, type ImportedStudy } from "../lib/write-import.js";
import { convertStudy } from "./convert.js";
import {
  agentPath,
  CONTROL_AGENT_FILE,
  MAX_SOURCE_BYTES,
  RESULTS_FILE,
  sourceUrl,
} from "./source.js";
import type { ToolFacts } from "./tool-facts.js";

export interface ImportOptions {
  dataDir: string;
  facts: Readonly<Record<string, ToolFacts>>;
  /** For tests. */
  fetch?: typeof globalThis.fetch;
}

/** Downloads the study at its pinned commit and writes its plugin and evidence files. */
export async function importTokenBench(options: ImportOptions): Promise<ImportedStudy> {
  const { dataDir, facts, fetch } = options;
  const read = async (file: string) =>
    parseJson(
      await download(sourceUrl(file), { fetch, maxBytes: MAX_SOURCE_BYTES }),
      MAX_SOURCE_BYTES,
    );
  const agentFiles = {
    baseline: CONTROL_AGENT_FILE,
    ...Object.fromEntries(Object.entries(facts).map(([id, { agentFile }]) => [id, agentFile])),
  };
  const [results, agents] = await Promise.all([
    read(RESULTS_FILE),
    Promise.all(
      Object.entries(agentFiles).map(async ([id, file]) => [id, await read(agentPath(file))] as const),
    ),
  ]);
  const study = convertStudy({ results, agents: Object.fromEntries(agents), facts });
  writeImport(dataDir, study);
  return study;
}
