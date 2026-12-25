import { z } from "zod";

/** Tag v0.1.1, whose `pyproject.toml` gives version 0.1.1. */
export const SOURCE_COMMIT = "caeb74c060f5c9523d101abc926b5a309f85d693";
export const STUDY_ID = "skill-placebo-v0.1.1";
export const STUDY_REPO = "https://github.com/simonether/skill-placebo";
export const RESULTS_FILE = "results/main/claude-code.json";
export const LOCK_FILE = "skills.lock.json";

export const sourceUrl = (file: string): string =>
  `https://raw.githubusercontent.com/simonether/skill-placebo/${SOURCE_COMMIT}/${file}`;

/**
 * Passed explicitly in every run: "Reasoning effort" in METHOD.md section 5, `reasoning_effort` in
 * src/skill_placebo/harnesses.py, and all 450 result.json files in results/main/claude-code/trials.
 */
export const EFFORT = "medium";

const interval = z.tuple([z.number(), z.number()]);
const count = z.int().positive();

const vsNoSkill = z.object({
  cost_vs_baseline: z.object({
    ratio: z.number(),
    ratio_ci: interval,
    n_tasks: count,
    n_treat: count,
    n_control: count,
  }),
  pass_vs_baseline: z.object({
    diff_pp: z.number(),
    diff_ci_pp: interval,
    pass_arm: z.number(),
    pass_baseline: z.number(),
  }),
});

const vsPlacebo = z.object({
  verdict: z.enum([
    "beats placebo",
    "trade-off",
    "worse than placebo",
    "no better than placebo",
  ]),
  n_tasks: count,
  n_treat: count,
  n_control: count,
  ratio: z.number(),
  ratio_ci: interval,
  diff_pp: z.number(),
  diff_ci_pp: interval,
  pass_treat: z.number(),
  pass_control: z.number(),
});

/** The parts of `results/main/claude-code.json` we use. Other keys are ignored. */
export const resultsSchema = z.object({
  meta: z.object({
    harness: z.literal("claude-code"),
    model: z.string(),
    cli_version: z.string(),
    date: z.iso.date(),
  }),
  vs_baseline: z.record(z.string(), vsNoSkill),
  comparisons: z.record(z.string(), vsPlacebo),
});

/** The parts of `skills.lock.json` we use. */
export const lockSchema = z.object({
  skills: z.array(
    z.object({
      id: z.string(),
      repo: z.string().regex(/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/),
      sha: z.string().regex(/^[0-9a-f]{40}$/),
    }),
  ),
});

export type Results = z.infer<typeof resultsSchema>;
export type LockedSkill = z.infer<typeof lockSchema>["skills"][number];

/** One comparison, in the same shape for both comparators. Not rounded yet. */
export interface RawComparison {
  sample: { tasks: number; runsPlugin: number; runsComparator: number };
  cost: { ratio: number; ci95: [number, number] };
  pass: { plugin: number; comparator: number; diffPp: number; ciPp95: [number, number] };
}

export function againstNoSkill(raw: Results["vs_baseline"][string]): RawComparison {
  const { cost_vs_baseline: cost, pass_vs_baseline: pass } = raw;
  return {
    sample: { tasks: cost.n_tasks, runsPlugin: cost.n_treat, runsComparator: cost.n_control },
    cost: { ratio: cost.ratio, ci95: cost.ratio_ci },
    pass: {
      plugin: pass.pass_arm,
      comparator: pass.pass_baseline,
      diffPp: pass.diff_pp,
      ciPp95: pass.diff_ci_pp,
    },
  };
}

export function againstPlacebo(raw: Results["comparisons"][string]): RawComparison {
  return {
    sample: { tasks: raw.n_tasks, runsPlugin: raw.n_treat, runsComparator: raw.n_control },
    cost: { ratio: raw.ratio, ci95: raw.ratio_ci },
    pass: {
      plugin: raw.pass_treat,
      comparator: raw.pass_control,
      diffPp: raw.diff_pp,
      ciPp95: raw.diff_ci_pp,
    },
  };
}
