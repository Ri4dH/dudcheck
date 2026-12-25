import type { z } from "zod";
import {
  evidenceFileSchema,
  pluginFileSchema,
  type Evidence,
  type PluginEntry,
} from "../../src/evidence/schemas.js";
import { compareText } from "../lib/json-file.js";
import { roundComparison } from "../lib/round.js";
import type { PluginFacts } from "./plugin-facts.js";
import {
  againstNoSkill,
  againstPlacebo,
  EFFORT,
  LOCK_FILE,
  lockSchema,
  RESULTS_FILE,
  resultsSchema,
  SOURCE_COMMIT,
  STUDY_ID,
  STUDY_REPO,
  type LockedSkill,
  type RawComparison,
  type Results,
} from "./source.js";

export interface StudyInput {
  /** The parsed `results/main/claude-code.json`. */
  results: unknown;
  /** The parsed `skills.lock.json`. */
  lock: unknown;
  /** By the study's own skill id. */
  facts: Readonly<Record<string, PluginFacts>>;
}

export interface ConvertedStudy {
  plugins: PluginEntry[];
  evidence: Evidence[];
}

/**
 * Our own finding, checked on 2026-12-24. The study's price is in src/skill_placebo/collect.py. The
 * recorded cost is `cost_usd` in each result.json in results/main/claude-code/trials. Official prices:
 * https://platform.claude.com/docs/en/about-claude/pricing. All 18 ratios and their intervals were
 * recalculated from `cost_usd` with the study's method: none moved to another side of 1.
 */
const CACHE_PRICE_NOTE =
  "The study priced cache writes at $5 per million tokens, the 5-minute cache rate. The costs " +
  "Claude Code recorded match $8, the 1-hour rate, in 444 of its 450 runs. By our calculation, " +
  "using them would move this study's cost ratios by at most 0.04 and change no dudcheck verdict.";

// Limits the study states itself: README.md "Limits", METHOD.md sections 1, 5, 9 and 13.
const NOTES = [
  "Costs are estimates from token counts at list prices, not billed amounts.",
  CACHE_PRICE_NOTE,
  "Most tasks were at the pass-rate ceiling, so small differences in pass rate are hard to detect.",
  "Tasks take minutes. Benefits over long sessions weren't measured.",
];
const NOTES_NONE = [
  "Secondary comparison: the study's main comparison is with a placebo.",
  "Intervals aren't adjusted for testing nine skills, so a close call could be chance.",
];
const notesPlacebo = (verdict: string) => [
  `The study's own verdict is "${verdict}", which is adjusted for testing nine skills. The intervals aren't.`,
];

function parse<T>(label: string, schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issues = result.error.issues.map(({ path, message }) => `  ${path.join(".")}: ${message}`);
  throw new Error([`${label} doesn't have the expected shape:`, ...issues].join("\n"));
}

function checkSameSkills(sources: Record<string, string[]>): void {
  const lists = Object.entries(sources).map(([name, ids]) => `  ${name}: ${ids.sort().join(", ")}`);
  if (new Set(Object.values(sources).map((ids) => ids.join())).size === 1) return;
  throw new Error(["The sources don't cover the same skills:", ...lists].join("\n"));
}

function checkFacts({ id, repo, sha }: LockedSkill, facts: PluginFacts): void {
  if (facts.commit !== sha) {
    throw new Error(
      `${id}: the facts in plugin-facts.ts were confirmed at ${facts.commit}, but ${sha} was tested.`,
    );
  }
  const prefix = `https://github.com/${repo}/blob/${sha}/`;
  if (!facts.confirmedFrom.some((url) => url.startsWith(prefix))) {
    throw new Error(`${id}: confirmedFrom in plugin-facts.ts needs a link that starts with ${prefix}`);
  }
}

function toPlugin({ id, repo }: LockedSkill, facts: PluginFacts): PluginEntry {
  const lower = repo.toLowerCase();
  return parse(`${id}: the plugin entry`, pluginFileSchema, {
    schemaVersion: 1,
    id: lower.replace("/", "--"),
    name: facts.name,
    repo: lower,
    pluginNames: facts.pluginNames,
    contentHashes: facts.contentHashes,
    homepage: `https://github.com/${repo}`,
    authorReply: null,
    ...(facts.notTested && { notTested: facts.notTested }),
  } satisfies PluginEntry);
}

function toEvidence(
  comparator: Evidence["comparator"],
  skill: LockedSkill,
  pluginId: string,
  raw: RawComparison,
  meta: Results["meta"],
  facts: PluginFacts,
  notes: string[],
): Evidence {
  const label = `${skill.id} against ${comparator}`;
  const { sample, cost, pass } = roundComparison(label, raw);
  return parse(label, evidenceFileSchema, {
    schemaVersion: 1,
    pluginId,
    study: {
      id: STUDY_ID,
      title: "skill-placebo",
      url: STUDY_REPO,
      sourceFile: RESULTS_FILE,
      sourceCommit: SOURCE_COMMIT,
      license: "MIT",
      date: meta.date,
      relationship: "independent",
    },
    subject: { commit: skill.sha, version: facts.testedVersion },
    setup: {
      agent: meta.harness,
      agentVersion: meta.cli_version,
      model: meta.model,
      effort: EFFORT,
      activation: "installed-as-documented",
    },
    comparator,
    ...(facts.condition !== undefined && { condition: facts.condition }),
    sample,
    cost,
    pass,
    notes,
  } satisfies Evidence);
}

/** Turns the study's files into our entries, sorted by plugin id. Throws rather than guess. */
export function convertStudy({ results, lock, facts }: StudyInput): ConvertedStudy {
  const { meta, vs_baseline, comparisons } = parse(RESULTS_FILE, resultsSchema, results);
  const { skills } = parse(LOCK_FILE, lockSchema, lock);
  checkSameSkills({
    [LOCK_FILE]: skills.map(({ id }) => id),
    [`vs_baseline in ${RESULTS_FILE}`]: Object.keys(vs_baseline),
    [`comparisons in ${RESULTS_FILE}`]: Object.keys(comparisons),
    "plugin-facts.ts": Object.keys(facts),
  });

  const converted = skills.map((skill) => {
    const own = facts[skill.id];
    const none = vs_baseline[skill.id];
    const placebo = comparisons[skill.id];
    if (!own || !none || !placebo) throw new Error(`${skill.id}: missing from a source`);
    checkFacts(skill, own);

    const plugin = toPlugin(skill, own);
    const evidence = [
      toEvidence("none", skill, plugin.id, againstNoSkill(none), meta, own, [
        ...own.notes,
        ...NOTES_NONE,
        ...NOTES,
      ]),
      toEvidence("placebo", skill, plugin.id, againstPlacebo(placebo), meta, own, [
        ...own.notes,
        ...notesPlacebo(placebo.verdict),
        ...NOTES,
        ...(own.placeboNote === undefined ? [] : [own.placeboNote]),
      ]),
    ];
    return { plugin, evidence };
  });
  converted.sort((a, b) => compareText(a.plugin.id, b.plugin.id));
  return {
    plugins: converted.map(({ plugin }) => plugin),
    evidence: converted.flatMap(({ evidence }) => evidence),
  };
}
