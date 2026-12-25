import { z } from "zod";

/** `main` on 2026-12-24. The repo has no tags. */
export const SOURCE_COMMIT = "df1af9eedef41ee60f0dc2ddb5efe766a8d68986";
export const STUDY_ID = "skill-bench-v1";
export const STUDY_REPO = "https://github.com/Ajax-1/skill-bench";
/** The study's own statistics, which its `skillbench leaderboard` command computes from runs.jsonl. */
export const LEADERBOARD_FILE = "results/v1-haiku/leaderboard.json";
/** Versions, limits and the pinned commit of everything tested. */
export const MANIFEST_FILE = "results/v1-haiku/manifest.json";

export const sourceUrl = (file: string): string =>
  `https://raw.githubusercontent.com/Ajax-1/skill-bench/${SOURCE_COMMIT}/${file}`;

const count = z.int().positive();
const rate = z.number().min(0).max(1);

const effect = z.object({
  n_tasks: count,
  /** Runs of the tested arm, then of the arm it is compared with. */
  n_runs_a: count,
  n_runs_b: count,
  mean_a: z.number(),
  mean_b: z.number(),
  estimate: z.number(),
  ci_low: z.number(),
  ci_high: z.number(),
});

const row = z.object({
  arm: z.string(),
  runs: count,
  /** Share of runs in which the plugin's text reached the model. */
  trigger_rate: rate,
  resolve_rate: rate,
  vs: z.object({
    none: effect.extend({
      metric: z.literal("cost_usd"),
      kind: z.literal("ratio"),
      p_holm: rate,
    }),
  }),
  /** Pass rate against `none`. */
  guardrail: effect.extend({ metric: z.literal("resolved"), kind: z.literal("diff") }),
});

/** The parts of leaderboard.json we use. Other keys are ignored. */
export const leaderboardSchema = z.object({
  primary_metric: z.literal("cost_usd"),
  rows: z.array(row),
});

/** The parts of manifest.json we use. */
export const manifestSchema = z.object({
  created_at: z.iso.datetime({ offset: true }),
  agent: z.object({
    name: z.literal("claude-code"),
    version: z.string().regex(/^\d+\.\d+\.\d+ \(Claude Code\)$/),
    model: z.string(),
    effort: z.string().nullable(),
  }),
  arms: z.record(
    z.string(),
    z.object({
      kind: z.enum(["none", "memory", "plugin", "skill"]),
      repo: z.string().nullable(),
      commit: z.string().nullable(),
      path: z.string().nullable(),
      text: z.string().nullable(),
      env: z.record(z.string(), z.string()).nullable(),
    }),
  ),
});

export type LeaderboardRow = z.infer<typeof row>;
export type Manifest = z.infer<typeof manifestSchema>;
export type ManifestArm = Manifest["arms"][string];
