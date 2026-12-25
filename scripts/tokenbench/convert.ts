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
import {
  agentPath,
  agentSchema,
  CONTROL_AGENT_FILE,
  LAST_RUN_DATE,
  RESULTS_FILE,
  resultsSchema,
  SOURCE_COMMIT,
  STUDY_ID,
  STUDY_REPO,
  type Agent,
  type CostRow,
  type PassRow,
  type Results,
} from "./source.js";
import { REPEATED_CONTROL_COST, REPEATED_CONTROL_RUNS, type ToolFacts } from "./tool-facts.js";

export interface StudyInput {
  /** The parsed `results/results_all.json`. */
  results: unknown;
  /** The parsed files in `harness/agents/`: `baseline`, and one per key of `facts`. */
  agents: Readonly<Record<string, unknown>>;
  /** Tools without facts aren't imported. */
  facts: Readonly<Record<string, ToolFacts>>;
}

/** One arm's rows in the two leaderboards. */
interface Arm {
  cost: CostRow;
  pass: PassRow;
}

/**
 * Every arm ran with `--disable-slash-commands`, which Claude Code documents as "Disable all skills
 * and commands for this session". The plugins' hooks still ran: the study looked for their text in
 * each transcript. People who install a plugin have its skills on, so this stands by the verdict.
 */
const SKILLS_OFF_FLAG = "--disable-slash-commands";
const CONDITION = "with skills and slash commands switched off, the plugin's own included";

// From README.md, "Limitations", and METHODOLOGY.md, sections 2, 4, 5, 6 and 8.
const NOTES = {
  skills:
    "The study switched off all skills and slash commands, with and without the plugin. The rules the " +
    "plugin adds by itself at the start of a session did load. Its commands and the descriptions of " +
    "its skills didn't, so the cost in normal use may differ.",
  weights:
    "The cost ratio and pass rates are averages of three task sets that count equally: 55 short tasks, " +
    "13 chains of linked issues and 3 long tasks. So the 3 long tasks, with 6 runs per arm, decide a " +
    "third of the result.",
  cost: "Costs are what Claude Code reported for each run, which it estimates from token counts.",
  limits:
    "The intervals aren't adjusted for testing four tools. Tests ran on one Windows 10 computer, with " +
    "web search and web fetch off.",
  source:
    "The study calls itself independent but doesn't name who runs it. We found no link to a tested " +
    "plugin or a rival. Its hidden tests and raw logs aren't public. Its table of single runs is, and " +
    "gives the same results.",
};

const signedPercent = (value: number) =>
  `${value > 0 ? "+" : value < 0 ? "-" : ""}${Math.abs(value).toFixed(1)}%`;

function setsNote(tool: Arm, control: Arm): string {
  const part = (set: keyof CostRow["set_savings"]) =>
    `cost ${signedPercent(-tool.cost.set_savings[set])}, ` +
    `${tool.pass.set_success[set].toFixed(1)}% passed against ${control.pass.set_success[set].toFixed(1)}%`;
  return (
    `By task set, with the plugin against without. Short tasks: ${part("short")}. ` +
    `Chains: ${part("pro")}. Long tasks: ${part("custom")}.`
  );
}

const passNote = (tool: Arm, control: Arm) =>
  "The study gives no interval for pass rate and didn't test the difference, so a lower pass rate " +
  "with the plugin can't be ruled out. Without the equal weights, " +
  `${String(tool.cost.successes)} of ${String(tool.cost.graded_runs)} runs passed with it, ` +
  `${String(control.cost.successes)} of ${String(control.cost.graded_runs)} without. ` +
  "A chain fails if a single test does.";

const repeatedNote = (runs: number, cost: number) =>
  "In the long tasks, the study first dropped and repeated finished runs that left a program running " +
  `in the background: ${String(runs)} with this plugin and ${String(REPEATED_CONTROL_RUNS)} without. ` +
  `They cost $${cost.toFixed(2)} and $${REPEATED_CONTROL_COST.toFixed(2)}, which isn't in the results. ` +
  "It later kept such runs. It doesn't say whether the dropped ones passed.";

function parse<T>(label: string, schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issues = result.error.issues.map(({ path, message }) => `  ${path.join(".")}: ${message}`);
  throw new Error([`${label} doesn't have the expected shape:`, ...issues].join("\n"));
}

/** The comparison is only with "no plugin" if the control's command line adds nothing. */
function checkControl({ command_template: command, env }: Agent): void {
  const adds = ["--plugin-dir", "--settings", "--append-system-prompt", "--mcp-config", "--agents"];
  if (Object.keys(env).length > 0 || command.some((part) => adds.includes(part))) {
    throw new Error(`${agentPath(CONTROL_AGENT_FILE)}: the control adds something`);
  }
  if (!command.includes(SKILLS_OFF_FLAG)) {
    throw new Error(`${agentPath(CONTROL_AGENT_FILE)}: no ${SKILLS_OFF_FLAG}, so our notes are wrong`);
  }
}

/** The plugin must be the only difference from the control. */
function checkFacts(id: string, facts: ToolFacts, agent: Agent, control: Agent, tested: string) {
  const expected = {
    command_template: [...control.command_template, "--plugin-dir", facts.pluginDir],
    env: facts.env,
  };
  if (!isDeepStrictEqual(agent, expected)) {
    throw new Error(
      `${id}: ${agentPath(facts.agentFile)} doesn't match tool-facts.ts:\n` +
        `  ${JSON.stringify(agent)}\n  ${JSON.stringify(expected)}`,
    );
  }
  // The sentence names a released version, or else a short commit.
  const names = [`${id} ${facts.testedVersion}`, `${id} upstream ${facts.commit.slice(0, 7)}`];
  if (!names.some((name) => tested.includes(name))) {
    throw new Error(`${id}: set_tested in ${RESULTS_FILE} has neither ${names.join(" nor ")}`);
  }
  const prefix = `https://github.com/${facts.repo}/blob/${facts.commit}/`;
  if (facts.confirmedFrom.length === 0 || !facts.confirmedFrom.every((url) => url.startsWith(prefix))) {
    throw new Error(`${id}: confirmedFrom in tool-facts.ts needs links that start with ${prefix}`);
  }
}

function findArm({ cost, quality }: Results["leaderboards"], condition: string): Arm {
  const [costRow, ...otherCosts] = cost.filter((row) => row.condition === condition);
  const [passRow, ...otherPasses] = quality.filter((row) => row.condition === condition);
  if (!costRow || !passRow || otherCosts.length + otherPasses.length > 0) {
    throw new Error(`${condition}: must be exactly once in each leaderboard of ${RESULTS_FILE}`);
  }
  return { cost: costRow, pass: passRow };
}

/** The value after a flag, such as the model after `--model`. */
function flagValue({ command_template: command }: Agent, flag: string): string {
  const value = command[command.indexOf(flag) + 1];
  if (!command.includes(flag) || value === undefined) throw new Error(`the command has no ${flag}`);
  return value;
}

function toComparison(id: string, tool: Arm, control: Arm): Comparison {
  const { tasks, runs, savings_pct, change_ci_low: low, change_ci_high: high } = tool.cost;
  const sizes = [tool, control].flatMap(({ cost, pass }) => [
    [cost.tasks, cost.runs],
    [cost.tasks, cost.graded_runs],
    [cost.tasks, pass.graded_runs],
  ]);
  if (!sizes.every((size) => isDeepStrictEqual(size, [tasks, runs]))) {
    throw new Error(`${id}: cost and pass rate don't cover the same runs in both arms`);
  }
  if (low === undefined || high === undefined) throw new Error(`${id}: no interval for cost`);
  return {
    sample: { tasks, runsPlugin: runs, runsComparator: runs },
    cost: { ratio: 1 - savings_pct / 100, ci95: [1 + low / 100, 1 + high / 100] },
    // The published rates have one decimal. Worked out from runs.csv by hand, both differences
    // round to the same: -3.54 for ponytail and -0.98 for caveman.
    pass: {
      plugin: tool.pass.success_rate / 100,
      comparator: control.pass.success_rate / 100,
      diffPp: tool.pass.success_rate - control.pass.success_rate,
      ciPp95: null,
    },
  };
}

function toPlugin(id: string, facts: ToolFacts): PluginEntry {
  const repo = facts.repo.toLowerCase();
  return parse(`${id}: the plugin entry`, pluginFileSchema, {
    schemaVersion: 1,
    id: repo.replace("/", "--"),
    name: facts.name,
    repo,
    pluginNames: facts.pluginNames,
    contentHashes: [],
    homepage: `https://github.com/${facts.repo}`,
    authorReply: null,
  } satisfies PluginEntry);
}

/** Turns the study's files into our entries, sorted by plugin id. Throws rather than guess. */
export function convertStudy({ results, agents, facts }: StudyInput): ImportedStudy {
  const { baseline, set_tested, leaderboards } = parse(RESULTS_FILE, resultsSchema, results);
  const controlAgent = parse(agentPath(CONTROL_AGENT_FILE), agentSchema, agents["baseline"]);
  checkControl(controlAgent);
  const control = findArm(leaderboards, baseline);
  const agentVersion = /\bClaude Code (\d+\.\d+\.\d+)/.exec(set_tested)?.[1];
  if (agentVersion === undefined) throw new Error(`${RESULTS_FILE}: no Claude Code version`);

  const converted = Object.entries(facts).map(([id, own]) => {
    const agent = parse(agentPath(own.agentFile), agentSchema, agents[id]);
    checkFacts(id, own, agent, controlAgent, set_tested);
    const tool = findArm(leaderboards, own.condition);
    const plugin = toPlugin(id, own);
    const label = `${id} against none`;
    const { sample, cost, pass } = roundComparison(label, toComparison(id, tool, control));
    const evidence = parse(label, evidenceFileSchema, {
      schemaVersion: 1,
      pluginId: plugin.id,
      study: {
        id: STUDY_ID,
        title: "TokenBench",
        url: STUDY_REPO,
        sourceFile: RESULTS_FILE,
        sourceCommit: SOURCE_COMMIT,
        license: "CC-BY-4.0",
        date: LAST_RUN_DATE,
        relationship: "independent",
      },
      subject: { commit: own.commit, version: own.testedVersion },
      setup: {
        agent: "claude-code",
        agentVersion,
        model: flagValue(controlAgent, "--model"),
        effort: flagValue(controlAgent, "--effort"),
        activation: "installed-as-documented",
      },
      comparator: "none",
      condition: CONDITION,
      sample,
      cost,
      pass,
      notes: [
        passNote(tool, control),
        setsNote(tool, control),
        NOTES.weights,
        NOTES.skills,
        ...own.notes,
        repeatedNote(own.repeatedRuns, own.repeatedCost),
        NOTES.cost,
        NOTES.limits,
        NOTES.source,
      ],
    } satisfies Evidence);
    return { plugin, evidence };
  });
  converted.sort((a, b) => compareText(a.plugin.id, b.plugin.id));
  return {
    plugins: converted.map(({ plugin }) => plugin),
    evidence: converted.map(({ evidence }) => evidence),
  };
}
