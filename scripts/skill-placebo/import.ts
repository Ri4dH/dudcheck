import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pluginFileSchema, type PluginEntry } from "../../src/evidence/schemas.js";
import { download } from "../lib/download.js";
import { formatJson, parseJson } from "../lib/json-file.js";
import { evidenceFileName } from "../lib/validate-data.js";
import { convertStudy, type ConvertedStudy } from "./convert.js";
import type { PluginFacts } from "./plugin-facts.js";
import { LOCK_FILE, RESULTS_FILE, sourceUrl } from "./source.js";

export interface ImportOptions {
  dataDir: string;
  facts: Readonly<Record<string, PluginFacts>>;
  /** For tests. */
  fetch?: typeof globalThis.fetch;
}

/** An author's reply is added by hand later, so running the import again must keep it. */
function keepAuthorReply(path: string, plugin: PluginEntry): PluginEntry {
  if (!existsSync(path)) return plugin;
  const { authorReply } = pluginFileSchema.parse(parseJson(readFileSync(path)));
  return { ...plugin, authorReply };
}

function write(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, formatJson(value));
}

/** Downloads the study at its pinned commit and writes its plugin and evidence files. */
export async function importSkillPlacebo(options: ImportOptions): Promise<ConvertedStudy> {
  const { dataDir, facts, fetch } = options;
  const [results, lock] = await Promise.all(
    [RESULTS_FILE, LOCK_FILE].map(async (file) =>
      parseJson(await download(sourceUrl(file), { fetch })),
    ),
  );
  const { plugins, evidence } = convertStudy({ results, lock, facts });

  // The schemas allow only [a-z0-9._-] without ".." in ids, so these paths stay inside dataDir.
  for (const plugin of plugins) {
    const path = join(dataDir, "plugins", `${plugin.id}.json`);
    write(path, keepAuthorReply(path, plugin));
  }
  for (const item of evidence) {
    write(join(dataDir, "evidence", item.pluginId, evidenceFileName(item)), item);
  }
  return { plugins, evidence };
}
