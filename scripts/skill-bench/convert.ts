import { isDeepStrictEqual } from "node:util";
import type { z } from "zod";
import {
  evidenceFileSchema,
  pluginFileSchema,
  type Evidence,
  type PluginEntry,
} from "../../src/evidence/schemas.js";
import { compareText } from "../lib/json-file.js";
import { roundComparison, type Comparison } from "../lib/round.js";
import type { ImportedStudy } from "../lib/write-import.js";
import type { ArmFacts } from "./arm-facts.js";
import {
  LEADERBOARD_FILE,
  leaderboardSchema,
  MANIFEST_FILE,
  manifestSchema,
  SOURCE_COMMIT,
  STUDY_ID,
  STUDY_REPO,
  type LeaderboardRow,
  type Manifest,
  type ManifestArm,
} from "./source.js";

export interface StudyInput {
  /** The parsed `results/v1-haiku/leaderboard.json`. */
  leaderboard: unknown;
  /** The parsed `results/v1-haiku/manifest.json`. */
  manifest: unknown;
  /** By the study's own arm id. Arms without facts aren't imported. */
  facts: Readonly<Record<string, ArmFacts>>;
}

/**
 * Checked by hand on 2026-12-24. The planned pairs are 43 tasks and 2 repetitions in manifest.json.
 * The rest is in runs.jsonl beside it: 58 pairs of a task and a repetition were kept, and 6 have the
 * `discard_reason` "local 16-way CPU contention timeout; whole block discarded per protocol".
 * docs/02-design.md, line 256, says to run such a pair again, but runs.jsonl has no second attempt.
 */
const COVERAGE_NOTE =
  "The study planned 43 tasks with 2 runs each and finished 36: 22 tasks with 2 runs per arm and 14 " +
  "with 1. Its README says 2 runs for all 36. 28 of the 86 planned rounds are missing, for every arm. " +
  "In 6, 5 of them on the same library, runs hit the 15-minute limit on an overloaded computer, so slow " +
  "tasks count for less here. In 2, the study reached its Claude usage limit. The other 20 never started.";

// Limits from docs/METHODOLOGY.md, sections "Isolation", "Metrics" and "Limitations".
const NOTES = [
  COVERAGE_NOTE,
  "Costs are token counts at list prices, not billed amounts. The ratio is a geometric mean over tasks.",
  "Tasks are small fixes in Python libraries, and nearly every run passed. They can't show whether a plugin helps with harder work.",
  "The study set no effort level, so Claude Code's default applied. Web search and web fetch were off.",
];

const passNote = (failed: number) =>
  "Pass rates are averages over tasks, to match the difference the study published. Its results file " +
  "also has the share of all runs that passed, which can differ slightly." +
  (failed === 0
    ? " Every counted run passed in both arms, so the interval has no width. That doesn't prove there is no difference."
    : ` The gap comes from ${String(failed)} failed ${failed === 1 ? "run" : "runs"} with the plugin.`);

const adjustedNote = (pHolm: number) =>
  "The intervals aren't adjusted for testing seven setups. The study's adjusted p-value for the cost " +
  `difference is ${pHolm < 0.001 ? "below 0.001" : String(Number(pHolm.toFixed(3)))}.`;

function parse<T>(label: string, schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issues = result.error.issues.map(({ path, message }) => `  ${path.join(".")}: ${message}`);
  throw new Error([`${label} doesn't have the expected shape:`, ...issues].join("\n"));
}

/** The comparison is only with "no plugin" if the control arm really had nothing installed. */
function checkControl(control: ManifestArm | undefined): void {
  const empty = { kind: "none", repo: null, commit: null, path: null, text: null, env: null };
  if (!isDeepStrictEqual(control, empty)) {
    throw new Error(`${MANIFEST_FILE}: the arm "none" isn't empty`);
  }
}

function checkFacts(id: string, facts: ArmFacts, tested: ManifestArm): void {
  const { repo, commit, path, env } = facts;
  const expected = { kind: path === null ? "plugin" : "memory", repo, commit, path, text: null, env };
  if (!isDeepStrictEqual(tested, expected)) {
    throw new Error(
      `${id}: ${MANIFEST_FILE} doesn't match arm-facts.ts:\n` +
        `  ${JSON.stringify(tested)}\n  ${JSON.stringify(expected)}`,
    );
  }
  const prefix = `https://github.com/${repo}/blob/${commit}/`;
  if (facts.confirmedFrom.length === 0 || !facts.confirmedFrom.every((url) => url.startsWith(prefix))) {
    throw new Error(`${id}: confirmedFrom in arm-facts.ts needs links that start with ${prefix}`);
  }
}

/**
 * The study publishes the pass difference as an average over tasks, but pass rates only per run. The
 * two differ, because some tasks have one run and others two. If every run without the plugin passed,
 * the average over tasks is exactly 1 there, and 1 plus the difference with the plugin.
 */
function toComparison(id: string, row: LeaderboardRow): Comparison {
  const cost = row.vs.none;
  const pass = row.guardrail;
  if (row.trigger_rate !== 1) throw new Error(`${id}: it wasn't active in every run`);
  if (pass.mean_b !== 1) {
    throw new Error(`${id}: not every run without it passed, so the pass rate per task is unknown`);
  }
  const sizes = [cost, pass].map(({ n_tasks, n_runs_a, n_runs_b }) => [n_tasks, n_runs_a, n_runs_b]);
  if (!isDeepStrictEqual(sizes[0], sizes[1]) || cost.n_runs_a !== row.runs) {
    throw new Error(`${id}: cost and pass rate don't cover the same runs`);
  }
  return {
    sample: { tasks: cost.n_tasks, runsPlugin: cost.n_runs_a, runsComparator: cost.n_runs_b },
    cost: { ratio: cost.estimate, ci95: [cost.ci_low, cost.ci_high] },
    pass: {
      plugin: 1 + pass.estimate,
      comparator: 1,
      diffPp: pass.estimate * 100,
      ciPp95: [pass.ci_low * 100, pass.ci_high * 100],
    },
  };
}

function toPlugin(id: string, facts: ArmFacts): PluginEntry {
  const repo = facts.repo.toLowerCase();
  return parse(`${id}: the plugin entry`, pluginFileSchema, {
    schemaVersion: 1,
    id: repo.replace("/", "--"),
    name: facts.name,
    repo,
    pluginNames: facts.pluginNames,
    // Whole plugins or a CLAUDE.md were tested, never a single SKILL.md.
    contentHashes: [],
    homepage: `https://github.com/${facts.repo}`,
    authorReply: null,
    ...(facts.notTested && { notTested: facts.notTested }),
  } satisfies PluginEntry);
}

function toEvidence(
  id: string,
  pluginId: string,
  row: LeaderboardRow,
  { agent, created_at }: Manifest,
  facts: ArmFacts,
): Evidence {
  const label = `${id} against none`;
  const { sample, cost, pass } = roundComparison(label, toComparison(id, row));
  return parse(label, evidenceFileSchema, {
    schemaVersion: 1,
    pluginId,
    study: {
      id: STUDY_ID,
      title: "skill-bench",
      url: STUDY_REPO,
      sourceFile: LEADERBOARD_FILE,
      sourceCommit: SOURCE_COMMIT,
      license: "MIT",
      // The day the runs started. The results were published on 2026-11-20.
      date: created_at.slice(0, 10),
      relationship: "independent",
    },
    subject: { commit: facts.commit, version: facts.testedVersion },
    setup: {
      agent: agent.name,
      agentVersion: agent.version.replace(" (Claude Code)", ""),
      model: agent.model,
      effort: agent.effort,
      activation: "installed-as-documented",
    },
    comparator: "none",
    sample,
    cost,
    pass,
    notes: [
      ...facts.notes,
      ...NOTES,
      passNote(Math.round((1 - row.resolve_rate) * row.runs)),
      adjustedNote(row.vs.none.p_holm),
    ],
  } satisfies Evidence);
}

/** Turns the study's files into our entries, sorted by plugin id. Throws rather than guess. */
export function convertStudy({ leaderboard, manifest, facts }: StudyInput): ImportedStudy {
  const { rows } = parse(LEADERBOARD_FILE, leaderboardSchema, leaderboard);
  const meta = parse(MANIFEST_FILE, manifestSchema, manifest);
  checkControl(meta.arms["none"]);

  const converted = Object.entries(facts).map(([id, own]) => {
    const [row, ...others] = rows.filter(({ arm }) => arm === id);
    const tested = meta.arms[id];
    if (!row || !tested || others.length > 0) {
      throw new Error(`${id}: must be exactly once in ${LEADERBOARD_FILE} and ${MANIFEST_FILE}`);
    }
    checkFacts(id, own, tested);
    const plugin = toPlugin(id, own);
    return { plugin, evidence: toEvidence(id, plugin.id, row, meta, own) };
  });
  converted.sort((a, b) => compareText(a.plugin.id, b.plugin.id));
  return {
    plugins: converted.map(({ plugin }) => plugin),
    evidence: converted.map(({ evidence }) => evidence),
  };
}
