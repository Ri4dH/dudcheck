import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { indexSchema, type Evidence, type EvidenceIndex } from "../../src/evidence/schemas.js";
import { lastDataCommit } from "./git.js";
import { compareText, formatJson } from "./json-file.js";
import { formatProblem, validateData } from "./validate-data.js";

const sortKeys = ({ pluginId, study, setup, comparator }: Evidence) => [
  pluginId,
  study.id,
  setup.model,
  comparator,
];

function compareEvidence(a: Evidence, b: Evidence): number {
  const other = sortKeys(b);
  return sortKeys(a).reduce((order, key, i) => order || compareText(key, other[i] ?? ""), 0);
}

/** Builds the index from the committed `data/` folder of the repo at `root`. */
export function buildIndex(root: string): EvidenceIndex {
  const { problems, plugins, evidence } = validateData(join(root, "data"));
  if (problems.length > 0) {
    throw new Error(["data/ has problems:", ...problems.map(formatProblem)].join("\n"));
  }
  const { commit, date } = lastDataCommit(root);
  return indexSchema.parse({
    schemaVersion: 1,
    generatedAt: date,
    dataCommit: commit,
    plugins: plugins.sort((a, b) => compareText(a.id, b.id)),
    evidence: evidence.sort(compareEvidence),
  });
}

/** Builds the index and writes it to `index.json` at the repo root. */
export function writeIndex(root: string): EvidenceIndex {
  const index = buildIndex(root);
  writeFileSync(join(root, "index.json"), formatJson(index));
  return index;
}
