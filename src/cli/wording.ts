import type { Evidence, Interval } from "../evidence/schemas.js";
import type { ModelJudgement } from "../verdict/combine.js";
import { judgeEvidence, MIN_RUNS_PER_ARM, MIN_TASKS, mixedDirection } from "../verdict/verdict.js";

/** "+14", "-1", "0". Never "-0" or "+0". */
function signed(value: number, digits: number): string {
  const text = Math.abs(value).toFixed(digits);
  if (Number(text) === 0) return text;
  return `${value < 0 ? "-" : "+"}${text}`;
}

// Ratios have at most 3 decimals. Rounding first avoids errors such as 13.999999999999.
const percent = (ratio: number) => Math.round((ratio - 1) * 1000) / 10;

/** A whole number, unless that would hide a small difference. */
function shortPercent(ratio: number): string {
  const value = percent(ratio);
  return signed(value, Math.abs(value) < 0.5 ? 1 : 0).replace(/^0\.0$/, "0");
}

/** "+14.0% [+8.0%, +21.4%]" */
export function costDetail(cost: Evidence["cost"]): string {
  if (cost === null) return "not measured";
  const show = (ratio: number) => `${signed(percent(ratio), 1)}%`;
  return `${show(cost.ratio)} ${intervalText(cost.ci95, show)}`;
}

/** "+3.3 points [0.0, +10.0], 90.0% against 86.7%" */
export function passDetail(pass: Evidence["pass"]): string {
  if (pass === null) return "not measured";
  const show = (points: number) => signed(points, 1);
  const rate = (value: number) => `${(value * 100).toFixed(1)}%`;
  return (
    `${show(pass.diffPp)} points ${intervalText(pass.ciPp95, show)}, ` +
    `${rate(pass.plugin)} against ${rate(pass.comparator)}`
  );
}

function intervalText(interval: Interval | null, show: (value: number) => string): string {
  if (interval === null) return "(no interval published)";
  return `[${show(interval[0])}, ${show(interval[1])}]`;
}

/** Says what the evidence found, in the words methodology.md allows. */
function findings(evidence: Evidence): string {
  const { verdict } = judgeEvidence(evidence);
  const cost =
    evidence.cost === null ? undefined : `${shortPercent(evidence.cost.ratio)}% cost`;
  const pass =
    evidence.pass === null ? undefined : `${signed(evidence.pass.diffPp, 1)} points in pass rate`;
  const both = [pass, cost ?? "cost not measured"].filter(Boolean).join(", ");
  const passBetter = (evidence.pass?.ciPp95?.[0] ?? 0) > 0;
  /** For a verdict that rests on cost. Without an interval, nothing is known to be proven or not. */
  const withPass = (unproven: string) => {
    if (pass === undefined) return `${cost ?? ""}, pass rate not measured`;
    const isTested = evidence.pass?.ciPp95 != null;
    return `${cost ?? ""}, ${isTested ? unproven : `${pass} (no interval published)`}`;
  };

  switch (verdict) {
    case "COSTS MORE":
      return withPass("no proven gain in pass rate");
    case "HELPS":
      if (passBetter) return both;
      return withPass("no proven change in pass rate");
    case "HURTS":
    case "MIXED":
      return both;
    case "DUD":
      return `any effect is small: ${both}`;
    case "UNCLEAR":
      return [cost ?? pass, unclearReason(evidence)].filter(Boolean).join(", ");
    case "UNTESTED":
      return NO_EVIDENCE;
  }
}

/** Why the result is `UNCLEAR`. More runs don't help if something wasn't measured. */
function unclearReason(evidence: Evidence): string {
  const { cost, pass, sample } = evidence;
  if (sample.tasks < MIN_TASKS) return "too few tasks to tell";
  if (runsPerArm(evidence) < MIN_RUNS_PER_ARM) return "too few runs to tell";
  const hasCost = cost !== null && cost.ci95 !== null;
  const hasPass = pass !== null && pass.ciPp95 !== null;
  if (hasCost && hasPass) return "too few runs to tell";
  if (!hasCost && !hasPass) return "no intervals published, so there's no telling";
  const [name, measured] = hasCost ? ["pass rate", pass] : ["cost", cost];
  const missing = measured === null ? `${name} not measured` : `no interval for ${name}`;
  return `no proven difference, ${missing}`;
}

const runsPerArm = ({ sample }: Evidence) => Math.min(sample.runsPlugin, sample.runsComparator);

/** The evidence whose numbers stand for a verdict. Studies are never averaged. */
function largest(evidence: readonly Evidence[]): Evidence | undefined {
  return [...evidence].sort(
    (a, b) => runsPerArm(b) - runsPerArm(a) || (a.study.date < b.study.date ? 1 : -1),
  )[0];
}

/** "HELPS", or "MIXED, better but dearer" */
export const resultText = (evidence: Evidence): string =>
  [judgeEvidence(evidence).verdict, mixedDirection(evidence)].filter(Boolean).join(", ");

/** When there is nothing more specific to say about an `UNTESTED` plugin. */
export const NO_EVIDENCE = "no evidence yet";

/** One line about a verdict, and the runs per arm of the study it quotes. */
export function summarize({ verdict, deciding }: ModelJudgement<Evidence>): {
  summary: string;
  runs: number | null;
} {
  const main = largest(deciding);
  if (main === undefined) return { summary: NO_EVIDENCE, runs: null };
  if (verdict === "CONFLICTING") {
    const results = deciding.map((item) => `${resultText(item)} (${item.study.title})`);
    return { summary: `clear results disagree: ${results.join("; ")}`, runs: null };
  }
  const others = deciding.length - 1;
  const more = others === 0 ? "" : ` (and ${String(others)} more)`;
  return { summary: findings(main) + more, runs: runsPerArm(main) };
}

const RELATIONSHIP_TEXT = {
  independent: undefined,
  "plugin-author": "study by the plugin's author",
  competitor: "study by a competitor",
} as const;

/** For a plugin whose only evidence is about the other question in methodology.md. */
export const PLACEBO_ONLY = "only compared with a placebo so far";

export const replyText = (url: string) => `the author replied: ${url}`;

/** What a reader must know next to a verdict, beyond its conditions. */
export function caveats(evidence: readonly Evidence[]): string[] {
  const found = evidence.flatMap(({ study, setup }) => [
    RELATIONSHIP_TEXT[study.relationship],
    setup.activation === "forced" ? "forced on for the test" : undefined,
  ]);
  return [...new Set(found.filter((text) => text !== undefined))];
}
