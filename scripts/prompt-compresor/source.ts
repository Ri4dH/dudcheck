import { z } from "zod";
import { parseJson } from "../lib/json-file.js";

/** The only commit in the repo on 2026-12-24. It has no tags. */
export const SOURCE_COMMIT = "b88b9e8301474c7c880254d52262699fc939ec5c";
/** The study has no version, so this is the month its runs ended. */
export const STUDY_ID = "prompt-compresor-2026-10";
export const STUDY_REPO = "https://github.com/tangero/prompt-compresor-benchmark";
/** The study's own results per setup, which its analysis/analyze.py computes. */
export const SUMMARY_FILE = "analysis/out/summary.csv";
/** One line per run: its setup, what was active, its cost and its tests. */
export const RUNS_FILE = "results.jsonl";

export const sourceUrl = (file: string): string =>
  `https://raw.githubusercontent.com/tangero/prompt-compresor-benchmark/${SOURCE_COMMIT}/${file}`;

/** Reads a CSV file without quotes, like this study's. Anything else is an error, not a guess. */
export function parseCsv(text: string): Record<string, string>[] {
  if (text.includes('"')) throw new Error("the CSV file has quotes, which this reader can't read");
  const [header = [], ...rows] = text
    .split(/\r?\n/)
    .filter((line) => line !== "")
    .map((line) => line.split(","));
  if (new Set(header).size !== header.length) throw new Error("the CSV file has a column twice");
  return rows.map((row, i) => {
    if (row.length !== header.length) {
      throw new Error(`row ${String(i + 1)} of the CSV file doesn't have ${String(header.length)} values`);
    }
    return Object.fromEntries(header.map((name, column) => [name, row[column] ?? ""]));
  });
}

/** Reads a file with one JSON value per line. */
export const parseJsonLines = (text: string): unknown[] =>
  text
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => parseJson(Buffer.from(line)));

// `Number("")` is 0, so an empty value must be refused first.
const numberText = z
  .string()
  .regex(/^-?\d+(\.\d+)?$/, "must be a number")
  .transform(Number);

/** The parts of summary.csv we use. Changes are in percent against the setup `baseline`. */
export const summarySchema = z.array(
  z.object({
    config: z.string(),
    runs: numberText.pipe(z.int().positive()),
    /** Runs the study had to throw away. */
    invalid: numberText.pipe(z.literal(0)),
    /** As if every run had started without anything in the prompt cache. */
    cost_cold_change_pct: numberText,
    /** With the costs that Claude Code reported. */
    cost_change_pct: numberText,
    success_rate: numberText.pipe(z.number().min(0).max(1)),
  }),
);

/** The parts of a line in results.jsonl we use. Other keys are ignored. */
export const runSchema = z.object({
  config: z.string(),
  task: z.string(),
  repetition: z.int().positive(),
  status: z.literal("ok"),
  /** The model asked for, and the one Claude Code said it started with. */
  model: z.string(),
  init_model: z.string(),
  effort: z.string(),
  cc_version: z.string().regex(/^\d+\.\d+\.\d+ \(Claude Code\)$/),
  /** The commit of the installed copy, read inside the container image. "-" for none. */
  tool_version: z.string(),
  activation_verified: z.boolean(),
  activation_note: z.string(),
  cost_usd: z.number().positive(),
  hidden_tests_pass: z.boolean(),
  /** The study ran the tests again for two tasks. It counts this result instead, and so do we. */
  reverify_hidden_tests_pass: z.boolean().optional(),
  finished_at: z.iso.datetime({ offset: true }),
});

export type SummaryRow = z.infer<typeof summarySchema>[number];
export type Run = z.infer<typeof runSchema>;
