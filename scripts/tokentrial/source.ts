import { z } from "zod";

/** `main` on 2026-12-24. The repo has no release for v0.3. */
export const SOURCE_COMMIT = "3ae22864e90e5444940a9bf2bde29f9ba9427e29";
export const STUDY_ID = "tokentrial-v0.3";
export const STUDY_REPO = "https://github.com/bishtashish708/tokentrial";
/** The study's own statistics, which its `tokentrial report` command computes from the records. */
export const SUMMARY_FILE = "results/v0.3-sonnet/summary.json";
/** One line per run. We take versions and dates from it, and check the summary against it. */
export const RECORDS_FILE = "results/v0.3-sonnet/raw/records.jsonl";
/** The arm with nothing installed. */
export const BASELINE = "baseline";

export const sourceUrl = (file: string): string =>
  `https://raw.githubusercontent.com/bishtashish708/tokentrial/${SOURCE_COMMIT}/${file}`;

const count = z.int().positive();
const interval = z.tuple([z.number(), z.number()]);
/** A relative change: 0.2 means 20% more. */
const change = z.object({ point: z.number(), ci95: interval });

const arm = z.object({
  runs: count,
  solved: count,
  cost_per_solved: z.number().positive(),
  mean_cost_per_run: z.number().positive(),
  /** The baseline has neither of these. */
  vs_baseline: change.optional(),
  vs_matched_control: change.optional(),
});

/** The parts of summary.json we use. Other keys are ignored. */
export const summarySchema = z.object({
  bootstrap: z.object({
    resamples: z.literal(10_000),
    method: z.literal("tasks, then runs within task"),
  }),
  manifest: z.object({ model: z.string(), task_ids: z.array(z.string()).min(1) }),
  arms: z.record(z.string(), arm),
});

/** The parts of one line of records.jsonl we use. */
export const recordSchema = z.object({
  run_id: z.string(),
  task: z.string(),
  arm: z.string(),
  solved: z.boolean(),
  model: z.string(),
  cost_usd: z.object({ total: z.number().positive() }),
  /** Calls Claude Code made to other models, by model. */
  usage_aux: z.record(z.string(), z.unknown()),
  started_at: z.iso.datetime({ offset: true }),
  /** Version of the tool under test. `null` if there was none. */
  arm_version: z.string().nullable(),
  hook_events: z.record(z.string(), z.number()),
  claude_init: z.object({
    model: z.string(),
    claude_code_version: z.string().regex(/^\d+\.\d+\.\d+$/),
    mcp_servers: z.array(z.unknown()),
  }),
});

export type StudyArm = z.infer<typeof arm>;
export type RunRecord = z.infer<typeof recordSchema>;
