import {
  evidenceFileSchema,
  pluginFileSchema,
  type Evidence,
  type PluginEntry,
} from "../../src/evidence/schemas.js";
import { roundComparison } from "../lib/round.js";
import { PONYTAIL_NOTES, type PonytailSource } from "./source.js";

/**
 * Its own entry, without plugin names or hashes: the study added ponytail's rules to the prompt, and
 * didn't install the plugin. Nobody with the plugin or the SKILL.md may get this result as theirs.
 */
const PLUGIN = {
  schemaVersion: 1,
  id: "dietrichgebert--ponytail--injected-ruleset",
  name: "ponytail ruleset (injected)",
  repo: "dietrichgebert/ponytail",
  pluginNames: [],
  contentHashes: [],
  homepage: "https://github.com/DietrichGebert/ponytail",
  authorReply: null,
} satisfies PluginEntry;

export function convertPonytail(source: PonytailSource): {
  plugin: PluginEntry;
  evidence: Evidence;
} {
  const { commit } = source;
  if (!commit.value.startsWith(commit.short)) {
    throw new Error(`The post names commit ${commit.short}, not ${commit.value}.`);
  }
  const { sample, cost, pass } = roundComparison("ponytail", {
    sample: {
      tasks: source.pairs.value,
      runsPlugin: source.runsPlugin.value,
      runsComparator: source.pairs.value,
    },
    // Exact: the median of (ratio - 1) is the median ratio, minus 1.
    cost: { ratio: 1 + source.costChangePercent.value / 100, ci95: null },
    pass: null,
  });
  const evidence = evidenceFileSchema.parse({
    schemaVersion: 1,
    pluginId: PLUGIN.id,
    study: {
      id: "jetbrains-ponytail",
      title: `JetBrains, "${source.title}"`,
      url: source.url,
      sourceFile: null,
      sourceCommit: null,
      license: null,
      date: source.date,
      relationship: "independent",
      retrievedAt: source.retrievedAt,
      archiveUrl: source.archiveUrl,
    },
    subject: { commit: commit.value, version: source.version.value },
    setup: {
      agent: "claude-code",
      agentVersion: source.agentVersion.value,
      model: source.model.value,
      effort: source.effort.value,
      activation: "forced",
    },
    comparator: "none",
    sample,
    cost,
    pass,
    notes: PONYTAIL_NOTES,
  } satisfies Evidence);
  return { plugin: pluginFileSchema.parse(PLUGIN), evidence };
}
