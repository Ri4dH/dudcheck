import type { Evidence, Interval } from "../evidence/schemas.js";

/** A verdict that one piece of evidence can give. */
export type EvidenceVerdict =
  | "UNTESTED"
  | "UNCLEAR"
  | "MIXED"
  | "HURTS"
  | "HELPS"
  | "COSTS MORE"
  | "DUD";

/** The parts of `Evidence` the rules use. */
export interface VerdictInput {
  comparator: Evidence["comparator"];
  condition?: Evidence["condition"];
  setup: Pick<Evidence["setup"], "model">;
  sample: Evidence["sample"];
  cost: Evidence["cost"];
  pass: Pick<NonNullable<Evidence["pass"]>, "diffPp" | "ciPp95"> | null;
}

export interface EvidenceJudgement {
  verdict: EvidenceVerdict;
  /** Number of the rule in methodology.md that decided. */
  rule: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  /** When false, any text about the verdict must say "pass rate not measured". */
  passMeasured: boolean;
}

// Changing any of these needs a public PR and a changelog entry. See methodology.md.
export const MIN_TASKS = 5;
export const MIN_RUNS_PER_ARM = 20;
const DUD_COST: Interval = [0.9, 1.1];
const DUD_PASS_PP: Interval = [-5, 5];

// All comparisons are strict: an interval that touches a boundary doesn't count.
const above = (range: Interval | null, limit: number) => range !== null && range[0] > limit;
const below = (range: Interval | null, limit: number) => range !== null && range[1] < limit;
const inside = (range: Interval | null, [low, high]: Interval) =>
  above(range, low) && below(range, high);

/** Applies the eight rules in methodology.md. The first that matches decides. */
export function judgeEvidence(evidence: VerdictInput): EvidenceJudgement {
  const { sample } = evidence;
  const cost = evidence.cost?.ci95 ?? null;
  const pass = evidence.pass?.ciPp95 ?? null;
  const result = (
    rule: EvidenceJudgement["rule"],
    verdict: EvidenceVerdict,
  ): EvidenceJudgement => ({ verdict, rule, passMeasured: evidence.pass !== null });

  if (evidence.comparator !== "none") return result(1, "UNTESTED");

  const tooSmall =
    sample.tasks < MIN_TASKS ||
    Math.min(sample.runsPlugin, sample.runsComparator) < MIN_RUNS_PER_ARM;
  if (tooSmall || (cost === null && pass === null)) return result(2, "UNCLEAR");

  const better = above(pass, 0);
  const worse = below(pass, 0);
  const cheaper = below(cost, 1);
  const dearer = above(cost, 1);

  if ((better && dearer) || (worse && cheaper)) return result(3, "MIXED");
  if (worse) return result(4, "HURTS");
  if (better || cheaper) return result(5, "HELPS");
  if (dearer) return result(6, "COSTS MORE");
  if (inside(cost, DUD_COST) && inside(pass, DUD_PASS_PP)) return result(7, "DUD");
  return result(8, "UNCLEAR");
}

export type MixedDirection = "better but dearer" | "worse but cheaper";

/** Which way a `MIXED` result points. `null` for every other verdict. */
export function mixedDirection(evidence: VerdictInput): MixedDirection | null {
  if (judgeEvidence(evidence).verdict !== "MIXED") return null;
  return above(evidence.pass?.ciPp95 ?? null, 0) ? "better but dearer" : "worse but cheaper";
}
