import { z } from "zod";

/** `main` on 2026-12-24. The repo has no tags; its first commit is titled "TokenBench V2". */
export const SOURCE_COMMIT = "e2b92250d0dfb5059e58ef978972867f38326887";
export const STUDY_ID = "tokenbench-2026-10";
export const STUDY_REPO = "https://github.com/tokenbench-app/TokenBench";
/** The day the last run ended, from METHODOLOGY.md. The last run in results/runs.csv agrees. */
export const LAST_RUN_DATE = "2026-10-29";
/** The study's own statistics over all three task sets. analysis/build_results.py defines them. */
export const RESULTS_FILE = "results/results_all.json";
/** About 460 kB, because it also holds the data for the study's charts. */
export const MAX_SOURCE_BYTES = 1_000_000;
/** The Claude Code command line of the runs with nothing added. */
export const CONTROL_AGENT_FILE = "claude_code_sonnet55_iso.json";

export const agentPath = (file: string): string => `harness/agents/${file}`;
export const sourceUrl = (file: string): string =>
  `https://raw.githubusercontent.com/tokenbench-app/TokenBench/${SOURCE_COMMIT}/${file}`;

const count = z.int().positive();
const percent = z.number().min(0).max(100);
const perSet = <T extends z.ZodType>(value: T) =>
  z.object({ short: value, pro: value, custom: value });

const costRow = z.object({
  condition: z.string(),
  tasks: count,
  runs: count,
  graded_runs: count,
  successes: z.int().nonnegative(),
  /** Above 0 is cheaper than the control. */
  savings_pct: z.number(),
  /** Change in cost, so the other way round: below 0 is cheaper. The control has none. */
  change_ci_low: z.number().optional(),
  change_ci_high: z.number().optional(),
  set_savings: perSet(z.number()),
});

const passRow = z.object({
  condition: z.string(),
  graded_runs: count,
  /** Mean of the pass rates of the three sets, in percent. */
  success_rate: percent,
  set_success: perSet(percent),
});

/** The parts of results_all.json we use. Other keys are ignored. */
export const resultsSchema = z.object({
  baseline: z.string(),
  /** Each of the three task sets counts the same. */
  all_view: z.literal(true),
  /** A sentence with the versions of Claude Code and of every tool. */
  set_tested: z.string(),
  leaderboards: z.object({ cost: z.array(costRow), quality: z.array(passRow) }),
});

/** The parts of harness/agents/*.json we use. */
export const agentSchema = z.object({
  command_template: z.array(z.string()),
  env: z.record(z.string(), z.string()),
});

export type Results = z.infer<typeof resultsSchema>;
export type CostRow = z.infer<typeof costRow>;
export type PassRow = z.infer<typeof passRow>;
export type Agent = z.infer<typeof agentSchema>;
