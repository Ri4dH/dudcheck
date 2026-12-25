import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { formatJson } from "../../../scripts/lib/json-file.js";
import { evidenceExample, pluginExample } from "../../fixtures/examples.js";

export const PLUGIN_FILE = "plugins/dietrichgebert--ponytail.json";
export const EVIDENCE_FILE =
  "evidence/dietrichgebert--ponytail/skill-placebo-v0.1.1--claude-opus-5-5--none.json";

/** Writes a file under `dataDir`, creating its folder. Anything but text or bytes becomes JSON. */
export function put(dataDir: string, file: string, content: unknown): void {
  const path = join(dataDir, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(
    path,
    typeof content === "string" || content instanceof Uint8Array ? content : formatJson(content),
  );
}

/** Fills `dataDir` with one valid plugin and one valid piece of evidence. */
export function putValidData(dataDir: string): void {
  put(dataDir, "LICENSE", "license text\n");
  put(dataDir, "evidence/NOTICE.md", "notices\n");
  put(dataDir, PLUGIN_FILE, pluginExample());
  put(dataDir, EVIDENCE_FILE, evidenceExample());
}
