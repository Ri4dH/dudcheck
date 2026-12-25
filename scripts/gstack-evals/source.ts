import { z } from "zod";

/** `main` on 2026-12-24. The repo has no tags. */
export const SOURCE_COMMIT = "f593b559e9ebdc22d131d5a132d1b5369c18fb5d";
/** The repo holds many studies, so the id names this one. */
export const STUDY_ID = "gstack-evals-skill-pack-h2h";
export const STUDY_REPO = "https://github.com/garrytan/gstack-evals";

/**
 * The results page beside this file has the status "superseded". Its correction, in
 * wiki/board/2026-11-20-geva-565-skill-pack-h2h-correction/, says that no count, interval or verdict
 * changes: it corrects how one gstack arm was set up and how the packs' own steps are described. So
 * the numbers come from here, and our notes follow the correction.
 */
export const ANALYSIS_FILE =
  "wiki/board/2026-11-19-geva-540-skill-pack-h2h-results/stage2-analysis.json";
/** One line per session: its cost, model, Claude Code version and what loaded. */
export const RECORDS_FILE =
  "wiki/board/2026-11-19-geva-540-skill-pack-h2h-session-data/session-records.jsonl";
/** What was installed for each arm, with a hash of the home folder that every session repeats. */
export const PINS_FILE = "wiki/plans/2026-11-15-geva-538-skill-pack-h2h-prereg/arms-pins.json";

/** The day the last session ended: "Dates" in the results page. */
export const STUDY_DATE = "2026-11-19";

export const sourceUrl = (file: string): string =>
  `https://raw.githubusercontent.com/garrytan/gstack-evals/${SOURCE_COMMIT}/${file}`;

const count = z.int().positive();
const rate = z.number().min(0).max(1);
const homeHash = z.string().regex(/^[0-9a-f]{64}$/);

const arm = z.object({
  /** O is ordinary bugs and features, B is security fixes. */
  class: z.enum(["O", "B"]),
  arm: z.string(),
  cell: z.object({ units: count }),
  /** Over every session, also one that couldn't be scored. */
  dollars: z.object({
    total: z.number().positive(),
    mean: z.number().positive(),
    per_verified_fix: z.number().positive(),
  }),
});

const packTest = z.object({
  label: z.string(),
  /** `a` is no pack and `b` is the pack, over the `n` tasks that were scored in both. */
  test: z.object({
    n: count,
    a_rate: rate,
    b_rate: rate,
    delta: z.number(),
    ci95: z.tuple([z.number(), z.number()]),
  }),
});

/** The parts of stage2-analysis.json we use. Other keys are ignored. */
export const analysisSchema = z.object({
  schema: z.literal("h2h-analysis.v1"),
  stage: z.literal("stage2"),
  arms: z.array(arm),
  none_vs_pack: z.array(packTest),
});

/** The parts of arms-pins.json we use. */
export const pinsSchema = z.object({
  arms: z.array(
    z.object({
      arm: z.string(),
      pins: z.array(z.object({ repo: z.string(), sha: z.string(), version: z.string().optional() })),
      home_tree_sha256: homeHash,
      claude_code_version: z.string().regex(/^\d+\.\d+\.\d+$/),
    }),
  ),
});

/** The parts of one line of session-records.jsonl we use. */
export const recordsSchema = z.array(
  z.object({
    arm: z.string(),
    stage: z.literal("stage2"),
    model: z.string(),
    cost_usd: z.number().min(0),
    /** This and `exposure` are `null` for the one session that never started, in an arm we skip. */
    claude_version: z.string().nullable(),
    home_tree_sha256: homeHash,
    exposure: z.object({ loaded: z.boolean(), markers: z.array(z.string()) }).nullable(),
  }),
);

export type Analysis = z.infer<typeof analysisSchema>;
export type Pins = z.infer<typeof pinsSchema>;
export type SessionRecord = z.infer<typeof recordsSchema>[number];
