import { z } from "zod";
import {
  evidenceFileSchema,
  pluginFileSchema,
  type Evidence,
  type PluginEntry,
} from "../../src/evidence/schemas.js";
import { roundComparison, type Comparison } from "../lib/round.js";
import type { ImportedStudy } from "../lib/write-import.js";
import type { ArmFacts } from "./facts.js";
import {
  BASELINE,
  RECORDS_FILE,
  recordSchema,
  SOURCE_COMMIT,
  STUDY_ID,
  STUDY_REPO,
  SUMMARY_FILE,
  summarySchema,
  type RunRecord,
  type StudyArm,
} from "./source.js";

export interface StudyInput {
  /** The parsed `summary.json`. */
  summary: unknown;
  /** The parsed lines of `records.jsonl`. */
  records: unknown[];
  facts: ArmFacts;
}

// Limits from results/v0.3/FINDINGS.md, sections "caveman", "Method notes" and "Limitations".
const NOTES = [
  "Costs are token counts at list prices, not billed amounts.",
  "Tasks are small and made for the study, and nearly every run passed. Caveman's rules are paid for in every session and can only pay off if there is enough prose to shorten. Longer sessions or longer answers may differ.",
  "The study set no effort level, so Claude Code's default applied. The intervals aren't adjusted for testing several tools.",
  "The study gives no interval for the pass rates. It says there were too few failures to compare them.",
];

function parse<T>(label: string, schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issues = result.error.issues.map(({ path, message }) => `  ${path.join(".")}: ${message}`);
  throw new Error([`${label} doesn't have the expected shape:`, ...issues].join("\n"));
}

const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const decimals = (value: number) => String(Number(value.toFixed(3)));

function findArm(arms: Record<string, StudyArm>, id: string): StudyArm {
  const arm = arms[id];
  if (arm === undefined) throw new Error(`${SUMMARY_FILE} has no arm ${id}`);
  return arm;
}

/** The summary must follow from the raw runs. */
function checkArm(id: string, arm: StudyArm, runs: RunRecord[], tasks: string[]): void {
  const perTask = tasks.map((task) => runs.filter((run) => run.task === task).length);
  if (runs.length !== arm.runs || perTask.some((size) => size !== arm.runs / tasks.length)) {
    throw new Error(`${id}: ${RECORDS_FILE} must have the same number of runs for every task`);
  }
  const cost = sum(runs.map((run) => run.cost_usd.total));
  const solved = runs.filter((run) => run.solved).length;
  if (
    solved !== arm.solved ||
    !near(cost / solved, arm.cost_per_solved) ||
    !near(cost / runs.length, arm.mean_cost_per_run)
  ) {
    throw new Error(`${id}: ${SUMMARY_FILE} doesn't match ${RECORDS_FILE}`);
  }
}

/** The arms may differ only in the plugin. Returns the one Claude Code version. */
function checkSetup(model: string, control: RunRecord[], plugin: RunRecord[], facts: ArmFacts): string {
  const runs = [...control, ...plugin];
  if (new Set(runs.map((run) => run.run_id)).size !== runs.length) {
    throw new Error(`${RECORDS_FILE} has a run more than once`);
  }
  if (control.some((run) => run.arm_version !== null || Object.keys(run.hook_events).length > 0)) {
    throw new Error(`${BASELINE} isn't empty: a run had a tool or a hook`);
  }
  for (const run of plugin) {
    if (run.arm_version !== `v${facts.testedVersion}`) {
      throw new Error(`${run.run_id}: it didn't test v${facts.testedVersion}`);
    }
    if (!run.hook_events[facts.hook]) throw new Error(`${run.run_id}: the plugin wasn't active`);
  }
  for (const run of runs) {
    if (run.model !== model || run.claude_init.model !== model) {
      throw new Error(`${run.run_id}: it didn't run on ${model}`);
    }
    if (run.claude_init.mcp_servers.length > 0) {
      throw new Error(`${run.run_id}: an MCP server was connected`);
    }
    if (Object.keys(run.usage_aux).length > 0) {
      throw new Error(`${run.run_id}: Claude Code called a second model`);
    }
  }
  const [version, ...others] = new Set(runs.map((run) => run.claude_init.claude_code_version));
  if (version === undefined || others.length > 0) {
    throw new Error("Both arms must have run on one Claude Code version");
  }
  return version;
}

/**
 * The study's cost measure is the cost of all runs divided by the runs that passed, so an arm that
 * fails more looks dearer. It publishes an interval only for that. We use it if the ratio of plain
 * cost per run lies in the same interval, and give both in the notes.
 */
function compare(control: StudyArm, plugin: StudyArm, tasks: number) {
  const { vs_baseline: against, vs_matched_control: matched } = plugin;
  if (!against || !matched) throw new Error(`${SUMMARY_FILE} has no comparison for the plugin`);
  const ratio = 1 + against.point;
  if (!near(ratio, plugin.cost_per_solved / control.cost_per_solved)) {
    throw new Error(`${SUMMARY_FILE}: the difference doesn't match the two costs`);
  }
  const plainRatio = plugin.mean_cost_per_run / control.mean_cost_per_run;
  const ci95: [number, number] = [1 + against.ci95[0], 1 + against.ci95[1]];
  if (plainRatio < ci95[0] || plainRatio > ci95[1]) {
    throw new Error(`The ratio of plain cost, ${decimals(plainRatio)}, is outside the interval`);
  }
  const rates = [plugin.solved / plugin.runs, control.solved / control.runs] as const;
  const comparison: Comparison = {
    sample: { tasks, runsPlugin: plugin.runs, runsComparator: control.runs },
    cost: { ratio, ci95 },
    pass: {
      plugin: rates[0],
      comparator: rates[1],
      diffPp: (rates[0] - rates[1]) * 100,
      ciPp95: null,
    },
  };
  const [low, high] = matched.ci95.map((end) => decimals(1 + end));
  const notes = [
    "The cost ratio is for cost per solved task: the cost of all runs divided by the runs that passed. " +
      `${String(plugin.solved)} of ${String(plugin.runs)} runs passed with the plugin and ` +
      `${String(control.solved)} of ${String(control.runs)} without. For plain cost per run, by our ` +
      `calculation from the study's averages, the ratio is ${decimals(plainRatio)}.`,
    "The study's main comparison is with a start hook that does nothing, not with no plugin. " +
      `There it found a ratio of ${decimals(1 + matched.point)}, 95% interval ${String(low)} to ${String(high)}.`,
  ];
  return { comparison, notes };
}

function toPlugin(facts: ArmFacts): PluginEntry {
  const repo = facts.repo.toLowerCase();
  return parse(`${facts.arm}: the plugin entry`, pluginFileSchema, {
    schemaVersion: 1,
    id: repo.replace("/", "--"),
    name: facts.name,
    repo,
    pluginNames: facts.pluginNames,
    // The whole plugin was tested, not a single SKILL.md.
    contentHashes: [],
    homepage: `https://github.com/${facts.repo}`,
    authorReply: null,
  } satisfies PluginEntry);
}

/** Turns the study's files into our entries. Throws rather than guess. */
export function convertStudy({ summary, records, facts }: StudyInput): ImportedStudy {
  const { manifest, arms } = parse(SUMMARY_FILE, summarySchema, summary);
  const runs = parse(RECORDS_FILE, z.array(recordSchema), records);
  const prefix = `https://github.com/${facts.repo}/blob/${facts.commit}/`;
  if (facts.confirmedFrom.length === 0 || !facts.confirmedFrom.every((url) => url.startsWith(prefix))) {
    throw new Error(`${facts.arm}: confirmedFrom in facts.ts needs links that start with ${prefix}`);
  }

  const control = findArm(arms, BASELINE);
  const tested = findArm(arms, facts.arm);
  const controlRuns = runs.filter(({ arm }) => arm === BASELINE);
  const testedRuns = runs.filter(({ arm }) => arm === facts.arm);
  const agentVersion = checkSetup(manifest.model, controlRuns, testedRuns, facts);
  checkArm(BASELINE, control, controlRuns, manifest.task_ids);
  checkArm(facts.arm, tested, testedRuns, manifest.task_ids);

  const plugin = toPlugin(facts);
  const label = `${facts.arm} against none`;
  const { comparison, notes } = compare(control, tested, manifest.task_ids.length);
  const days = [...controlRuns, ...testedRuns].map((run) =>
    new Date(run.started_at).toISOString().slice(0, 10),
  );
  const evidence = parse(label, evidenceFileSchema, {
    schemaVersion: 1,
    pluginId: plugin.id,
    study: {
      id: STUDY_ID,
      title: "TokenTrial",
      url: STUDY_REPO,
      sourceFile: SUMMARY_FILE,
      sourceCommit: SOURCE_COMMIT,
      license: "MIT",
      // The day of the last run.
      date: days.sort().at(-1) ?? "",
      relationship: "independent",
    },
    subject: { commit: facts.commit, version: facts.testedVersion },
    setup: {
      agent: "claude-code",
      agentVersion,
      model: manifest.model,
      effort: null,
      activation: "installed-as-documented",
    },
    comparator: "none",
    condition: facts.condition,
    ...roundComparison(label, comparison),
    notes: [...notes, ...facts.notes, ...NOTES],
  } satisfies Evidence);
  return { plugins: [plugin], evidence: [evidence] };
}
