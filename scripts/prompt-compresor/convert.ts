import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import {
  evidenceFileSchema,
  pluginFileSchema,
  type Evidence,
  type PluginEntry,
} from "../../src/evidence/schemas.js";
import { compareText } from "../lib/json-file.js";
import { roundComparison } from "../lib/round.js";
import type { ImportedStudy } from "../lib/write-import.js";
import type { PluginFacts } from "./plugin-facts.js";
import {
  RUNS_FILE,
  runSchema,
  SOURCE_COMMIT,
  STUDY_ID,
  STUDY_REPO,
  SUMMARY_FILE,
  summarySchema,
  type Run,
  type SummaryRow,
} from "./source.js";

export interface StudyInput {
  /** The rows of `analysis/out/summary.csv`. */
  summary: unknown;
  /** The lines of `results.jsonl`. */
  runs: unknown;
  /** By the study's own name for the setup. Setups without facts aren't imported. */
  facts: Readonly<Record<string, PluginFacts>>;
}

const CONTROL = "baseline";

// From REPORT.md, sections "Metodika" and "Omezení", and section 2 of docs/cc-token-bench-zadani.md.
const NOTES = [
  "The 4 tasks, run 3 times each, all come from one private TypeScript project. The study calls itself indicative and gives no intervals. By our rules that is too little for a clear verdict.",
  "Every run passed in both arms, so the pass rates can't show a difference. The study changed one task's hidden tests after the first runs, then checked every run of that task with the final version.",
  "Every run, with and without the plugin, also had a few of the tester's own claude.ai skills available. The study says that none was used.",
];

/**
 * The study publishes two costs. We take the one it names as its main comparison, for every plugin,
 * and give the other in this note. We repeated its calculation from the metrics.json file of each run on
 * 2026-12-24, and got the same cost for all 84 runs.
 */
const costNote = (billed: number) =>
  "The cost is the study's main figure: the average over tasks of the change in median cost, at list " +
  "prices, recalculated as if no run had reused text that an earlier run left in the prompt cache. " +
  "The study added this step because the random order of runs had decided which ones got that " +
  `discount. With the costs as Claude Code reported them, the difference is ${percent(billed)}.`;

const percent = (value: number) => `${value > 0 ? "+" : ""}${value.toFixed(1)}%`;

function parse<T>(label: string, schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issues = result.error.issues.map(({ path, message }) => `  ${path.join(".")}: ${message}`);
  throw new Error([`${label} doesn't have the expected shape:`, ...issues].join("\n"));
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length / 2;
  const pair = [sorted[Math.ceil(middle) - 1], sorted[Math.floor(middle)]];
  return pair.reduce<number>((sum, value) => sum + (value ?? NaN), 0) / 2;
}

const mean = (values: readonly number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

const passed = (run: Run) => run.reverify_hidden_tests_pass ?? run.hidden_tests_pass;
const passRate = (runs: readonly Run[]) => runs.filter(passed).length / runs.length;
const tasksOf = (runs: readonly Run[]) => [...new Set(runs.map(({ task }) => task))].sort();
const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;

/** The change in reported cost, worked out from the runs in the way the study describes. */
function billedChange(plugin: readonly Run[], control: readonly Run[]): number {
  const cost = (runs: readonly Run[], task: string) =>
    median(runs.filter((run) => run.task === task).map(({ cost_usd }) => cost_usd));
  return mean(tasksOf(control).map((task) => (cost(plugin, task) / cost(control, task) - 1) * 100));
}

/** The comparison is only with "no plugin" if the control really had nothing installed. */
function checkControl(control: readonly Run[]): void {
  const empty = control.every(
    (run) =>
      run.tool_version === "-" &&
      run.activation_verified &&
      run.activation_note === "plugins=[] mcp=[]",
  );
  if (control.length === 0 || !empty) {
    throw new Error(`${RUNS_FILE}: ${CONTROL} is missing, or had something installed`);
  }
}

function checkFacts(id: string, { repo, commit, confirmedFrom }: PluginFacts, runs: readonly Run[]): void {
  if (!runs.every(({ tool_version }) => tool_version === commit)) {
    throw new Error(`${id}: the tested commit isn't the one in plugin-facts.ts`);
  }
  if (!runs.every(({ activation_verified }) => activation_verified)) {
    throw new Error(`${id}: it wasn't active in every run`);
  }
  const prefix = `https://github.com/${repo}/blob/${commit}/`;
  if (confirmedFrom.length === 0 || !confirmedFrom.every((url) => url.startsWith(prefix))) {
    throw new Error(`${id}: confirmedFrom in plugin-facts.ts needs links that start with ${prefix}`);
  }
}

/** Both arms need the same tasks and repetitions, and the summary must follow from the runs. */
function checkNumbers(
  id: string,
  row: SummaryRow,
  runs: readonly Run[],
  control: readonly Run[],
): void {
  const cells = (list: readonly Run[]) =>
    list.map(({ task, repetition }) => `${task} ${String(repetition)}`).sort();
  if (!isDeepStrictEqual(cells(runs), cells(control)) || runs.length !== row.runs) {
    throw new Error(`${id}: ${RUNS_FILE} doesn't have the same runs as ${CONTROL} and the summary`);
  }
  if (!near(passRate(runs), row.success_rate)) {
    throw new Error(`${id}: the pass rate in the summary doesn't match the runs`);
  }
  if (!near(billedChange(runs, control), row.cost_change_pct)) {
    throw new Error(`${id}: the billed cost in the summary doesn't match the runs`);
  }
}

function toPlugin(id: string, facts: PluginFacts): PluginEntry {
  const repo = facts.repo.toLowerCase();
  return parse(`${id}: the plugin entry`, pluginFileSchema, {
    schemaVersion: 1,
    id: repo.replace("/", "--"),
    name: facts.name,
    repo,
    pluginNames: facts.pluginNames,
    // Whole plugins were tested, never a single SKILL.md.
    contentHashes: [],
    homepage: `https://github.com/${facts.repo}`,
    authorReply: null,
  } satisfies PluginEntry);
}

/** What must be the same in every run of both arms. */
const setupOf = (run: Run) => ({
  agentVersion: run.cc_version.replace(" (Claude Code)", ""),
  model: run.model,
  startedModel: run.init_model,
  effort: run.effort,
});

function toEvidence(
  id: string,
  pluginId: string,
  row: SummaryRow,
  runs: readonly Run[],
  control: readonly Run[],
  facts: PluginFacts,
): Evidence {
  const label = `${id} against none`;
  const all = [...control, ...runs];
  const [setup, ...others] = all.map(setupOf);
  if (
    setup === undefined ||
    setup.startedModel !== setup.model ||
    !others.every((other) => isDeepStrictEqual(other, setup))
  ) {
    throw new Error(`${id}: not every run had the same setup`);
  }
  const { sample, cost, pass } = roundComparison(label, {
    sample: {
      tasks: tasksOf(runs).length,
      runsPlugin: runs.length,
      runsComparator: control.length,
    },
    cost: { ratio: 1 + row.cost_cold_change_pct / 100, ci95: null },
    pass: {
      plugin: passRate(runs),
      comparator: passRate(control),
      diffPp: (passRate(runs) - passRate(control)) * 100,
      ciPp95: null,
    },
  });
  // One of the notes says so.
  if (passRate(all) !== 1) {
    throw new Error(`${id}: the pass rate isn't 100% in both arms, so the notes are wrong`);
  }
  return parse(label, evidenceFileSchema, {
    schemaVersion: 1,
    pluginId,
    study: {
      id: STUDY_ID,
      title: "prompt-compresor-benchmark",
      url: STUDY_REPO,
      sourceFile: SUMMARY_FILE,
      sourceCommit: SOURCE_COMMIT,
      license: null,
      // The day the last of these runs ended.
      date: new Date(Math.max(...all.map(({ finished_at }) => Date.parse(finished_at))))
        .toISOString()
        .slice(0, 10),
      relationship: "independent",
    },
    subject: { commit: facts.commit, version: facts.version },
    setup: {
      agent: "claude-code",
      agentVersion: setup.agentVersion,
      model: setup.model,
      effort: setup.effort,
      activation: "installed-as-documented",
    },
    comparator: "none",
    sample,
    cost,
    pass,
    notes: [...facts.notes, costNote(row.cost_change_pct), ...NOTES],
  } satisfies Evidence);
}

/** Turns the study's files into our entries, sorted by plugin id. Throws rather than guess. */
export function convertStudy({ summary, runs, facts }: StudyInput): ImportedStudy {
  const wanted = new Set([CONTROL, ...Object.keys(facts)]);
  const isWanted = (row: { config: string }) => wanted.has(row.config);
  const rows = parse(SUMMARY_FILE, summarySchema, summary).filter(isWanted);
  const allRuns = parse(RUNS_FILE, z.array(runSchema), runs).filter(isWanted);
  const runsOf = (id: string) => allRuns.filter(({ config }) => config === id);
  const control = runsOf(CONTROL);
  checkControl(control);

  const converted = Object.entries(facts).map(([id, own]) => {
    const [row, ...others] = rows.filter(({ config }) => config === id);
    if (!row || others.length > 0) throw new Error(`${id}: must be exactly once in ${SUMMARY_FILE}`);
    const tested = runsOf(id);
    checkFacts(id, own, tested);
    checkNumbers(id, row, tested, control);
    const plugin = toPlugin(id, own);
    return { plugin, evidence: toEvidence(id, plugin.id, row, tested, control, own) };
  });
  converted.sort((a, b) => compareText(a.plugin.id, b.plugin.id));
  return {
    plugins: converted.map(({ plugin }) => plugin),
    evidence: converted.map(({ evidence }) => evidence),
  };
}
