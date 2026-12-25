import type { Evidence, Interval } from "../../src/evidence/schemas.js";
import { judgeEvidence } from "../../src/verdict/verdict.js";

/** The measured parts of one comparison. `null` for what the source didn't measure or publish. */
export type Comparison = Pick<Evidence, "sample" | "cost" | "pass">;

/** Where the rules in methodology.md change their answer. */
const COST_BOUNDARIES = [0.9, 1, 1.1];
const PASS_BOUNDARIES = [-5, 0, 5];

/** Adding 0 turns -0 into 0. */
const round = (value: number, places: number) => Number(value.toFixed(places)) + 0;

function checkBoundaries(
  label: string,
  measure: "cost" | "pass",
  before: Interval | null,
  after: Interval | null,
): void {
  if (before === null || after === null) return;
  const boundaries = measure === "cost" ? COST_BOUNDARIES : PASS_BOUNDARIES;
  for (const i of [0, 1] as const) {
    for (const limit of boundaries) {
      if (Math.sign(before[i] - limit) === Math.sign(after[i] - limit)) continue;
      throw new Error(
        `${label}: rounding ${measure} ${String(before[i])} to ${String(after[i])} would move an ` +
          `interval end onto or across the boundary at ${String(limit)}.`,
      );
    }
  }
}

const roundInterval = (interval: Interval | null, places: number): Interval | null =>
  interval && [round(interval[0], places), round(interval[1], places)];

/**
 * Rounds to the precision in data-format.md: 3 decimals for ratios and rates, 1 for points. Throws
 * if that would change a verdict, or put an interval end on another side of a verdict boundary.
 */
export function roundComparison<T extends Comparison>(label: string, raw: T): T {
  const { cost, pass } = raw;
  const rounded: T = {
    ...raw,
    cost: cost && { ratio: round(cost.ratio, 3), ci95: roundInterval(cost.ci95, 3) },
    pass: pass && {
      plugin: round(pass.plugin, 3),
      comparator: round(pass.comparator, 3),
      diffPp: round(pass.diffPp, 1),
      ciPp95: roundInterval(pass.ciPp95, 1),
    },
  };

  // Judged as if against no plugin even for a placebo, so the numbers are always tested.
  const verdict = (comparison: Comparison) =>
    judgeEvidence({ ...comparison, comparator: "none", setup: { model: "" } }).verdict;
  const [before, after] = [verdict(raw), verdict(rounded)];
  if (before !== after) {
    throw new Error(`${label}: rounding would change the verdict from ${before} to ${after}.`);
  }
  checkBoundaries(label, "cost", cost?.ci95 ?? null, rounded.cost?.ci95 ?? null);
  checkBoundaries(label, "pass", pass?.ciPp95 ?? null, rounded.pass?.ciPp95 ?? null);
  return rounded;
}
