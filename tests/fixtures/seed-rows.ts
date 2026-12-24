import type { Interval } from "../../src/evidence/schemas.js";
import type { EvidenceVerdict, VerdictInput } from "../../src/verdict/verdict.js";

/**
 * The nine "against no skill" rows of seed-data.md, copied from the table.
 * skill-placebo v0.1.1, claude-opus-5-5, 15 tasks, 30 runs per arm.
 */
type Row = [
  skill: string,
  ratio: number,
  costCi: Interval,
  diffPp: number,
  passCi: Interval,
  verdict: EvidenceVerdict,
];

const rows: Row[] = [
  ["agent-skills", 1.095, [1.018, 1.193], -3.3, [-10.0, 0.0], "COSTS MORE"],
  ["caveman", 1.14, [1.08, 1.214], 3.3, [0.0, 10.0], "COSTS MORE"],
  ["compound-engineering", 1.162, [1.048, 1.302], 0.0, [-10.0, 10.0], "COSTS MORE"],
  ["planning-with-files", 1.152, [1.012, 1.355], -6.7, [-20.0, 6.7], "COSTS MORE"],
  ["i-have-adhd", 1.024, [0.913, 1.151], 0.0, [-10.0, 10.0], "UNCLEAR"],
  ["karpathy", 1.105, [0.966, 1.226], -3.3, [-13.3, 6.7], "UNCLEAR"],
  ["mattpocock", 1.069, [0.97, 1.195], -3.3, [-13.3, 6.7], "UNCLEAR"],
  ["ponytail", 0.989, [0.809, 1.126], 3.3, [0.0, 10.0], "UNCLEAR"],
  ["superpowers", 1.092, [0.953, 1.25], -3.3, [-10.0, 0.0], "UNCLEAR"],
];

export interface SeedRow {
  skill: string;
  expected: EvidenceVerdict;
  input: VerdictInput;
}

export const seedRows: SeedRow[] = rows.map(
  ([skill, ratio, costCi, diffPp, passCi, expected]) => ({
    skill,
    expected,
    input: {
      comparator: "none",
      setup: { model: "claude-opus-5-5" },
      sample: { tasks: 15, runsPlugin: 30, runsComparator: 30 },
      cost: { ratio, ci95: costCi },
      pass: { diffPp, ciPp95: passCi },
    },
  }),
);
