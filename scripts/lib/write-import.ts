import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import {
  evidenceFileSchema,
  pluginFileSchema,
  type Evidence,
  type PluginEntry,
} from "../../src/evidence/schemas.js";
import { formatJson, parseJson } from "./json-file.js";
import { evidenceFileName } from "./validate-data.js";

export interface ImportedStudy {
  plugins: PluginEntry[];
  evidence: Evidence[];
}

/** An author's reply is added by hand later, so an import must keep it. */
function mergeEntry(path: string, plugin: PluginEntry): PluginEntry {
  if (!existsSync(path)) return plugin;
  const existing = pluginFileSchema.parse(parseJson(readFileSync(path)));
  const merged = { ...plugin, authorReply: existing.authorReply };
  if (isDeepStrictEqual(existing, merged)) return merged;
  throw new Error(
    `data/plugins/${plugin.id}.json already exists and says something else. Compare both with the ` +
      "plugin's repo, then correct the one that is wrong.",
  );
}

function write(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, formatJson(value));
}

/**
 * Writes one study's files. Several studies can cover the same plugin, so an entry that exists must
 * say the same. Checks everything before it writes anything.
 */
export function writeImport(dataDir: string, study: ImportedStudy): void {
  // The schemas allow only [a-z0-9._-] without ".." in ids, so these paths stay inside dataDir.
  const plugins = study.plugins.map((entry) => {
    const plugin = pluginFileSchema.parse(entry);
    const path = join(dataDir, "plugins", `${plugin.id}.json`);
    return [path, mergeEntry(path, plugin)] as const;
  });
  const evidence = study.evidence.map((entry) => {
    const item = evidenceFileSchema.parse(entry);
    return [join(dataDir, "evidence", item.pluginId, evidenceFileName(item)), item] as const;
  });
  for (const [path, value] of [...plugins, ...evidence]) write(path, value);
}
