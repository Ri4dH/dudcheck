import { writeImport, type ImportedStudy } from "../lib/write-import.js";
import { convertPonytail } from "./convert.js";
import { PONYTAIL } from "./source.js";

/** Writes the plugin and evidence files. Needs no network: the numbers are in source.ts. */
export function importJetbrains(dataDir: string): ImportedStudy {
  const { plugin, evidence } = convertPonytail(PONYTAIL);
  const study = { plugins: [plugin], evidence: [evidence] };
  writeImport(dataDir, study);
  return study;
}
