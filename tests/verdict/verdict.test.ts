import { describe, expect, it } from "vitest";
import type { Interval } from "../../src/evidence/schemas.js";
import {
  judgeEvidence, mixedDirection,
  type EvidenceVerdict,
  type VerdictInput,
} from "../../src/verdict/verdict.js";
import { seedRows } from "../fixtures/seed-rows.js";

/** Evidence with the given intervals. `null` means the interval wasn't published. */
function input(
  costCi: Interval | null,
  passCi: Interval | null,
  overrides: Partial<VerdictInput> = {},
): VerdictInput {
  return {
    comparator: "none",
    setup: { model: "claude-opus-5-5" },
    sample: { tasks: 15, runsPlugin: 30, runsComparator: 30 },
    cost: { ratio: 1, ci95: costCi },
    pass: { diffPp: 0, ciPp95: passCi },
    ...overrides,
  };
}

const WIDE_COST: Interval = [0.8, 1.2];
const WIDE_PASS: Interval = [-10, 10];

describe("seed data", () => {
  it("has nine rows", () => {
    expect(seedRows).toHaveLength(9);
  });

  it.each(seedRows)("$skill is $expected", ({ input, expected }) => {
    expect(judgeEvidence(input).verdict).toBe(expected);
  });
});

describe("rule 1: no evidence against none", () => {
  it("does not turn a placebo comparison into a verdict", () => {
    const placebo = input([0.7, 0.9], [5, 15], { comparator: "placebo" });
    expect(judgeEvidence(placebo)).toMatchObject({ verdict: "UNTESTED", rule: 1 });
  });
});

describe("rule 2: too little data", () => {
  const clear: [Interval, Interval] = [[0.7, 0.9], [5, 15]];

  it.each([
    ["4 tasks", { tasks: 4, runsPlugin: 30, runsComparator: 30 }],
    ["19 plugin runs", { tasks: 15, runsPlugin: 19, runsComparator: 30 }],
    ["19 comparator runs", { tasks: 15, runsPlugin: 30, runsComparator: 19 }],
  ])("%s is UNCLEAR even with clear intervals", (_name, sample) => {
    expect(judgeEvidence(input(...clear, { sample }))).toMatchObject({
      verdict: "UNCLEAR",
      rule: 2,
    });
  });

  it("accepts exactly 5 tasks and 20 runs per arm", () => {
    const sample = { tasks: 5, runsPlugin: 20, runsComparator: 20 };
    expect(judgeEvidence(input(...clear, { sample })).verdict).toBe("HELPS");
  });

  it.each([
    ["both intervals unpublished", input(null, null)],
    ["neither outcome measured", input(null, null, { cost: null, pass: null })],
    ["cost not measured, pass interval unpublished", input(null, null, { cost: null })],
  ])("%s is UNCLEAR", (_name, evidence) => {
    expect(judgeEvidence(evidence)).toMatchObject({ verdict: "UNCLEAR", rule: 2 });
  });
});

describe("rules 3 to 8", () => {
  it.each<[string, Interval | null, Interval | null, EvidenceVerdict, number]>([
    ["better and dearer", [1.01, 1.2], [1, 10], "MIXED", 3],
    ["worse and cheaper", [0.8, 0.99], [-10, -1], "MIXED", 3],
    ["worse", WIDE_COST, [-10, -1], "HURTS", 4],
    ["worse and dearer", [1.01, 1.2], [-10, -1], "HURTS", 4],
    ["better", WIDE_COST, [1, 10], "HELPS", 5],
    ["cheaper", [0.8, 0.99], WIDE_PASS, "HELPS", 5],
    ["better and cheaper", [0.8, 0.99], [1, 10], "HELPS", 5],
    ["dearer", [1.01, 1.2], WIDE_PASS, "COSTS MORE", 6],
    ["dearer by a small, certain amount", [1.01, 1.05], [-1, 1], "COSTS MORE", 6],
    ["both intervals tight", [0.95, 1.05], [-3, 3], "DUD", 7],
    ["both intervals wide", WIDE_COST, WIDE_PASS, "UNCLEAR", 8],
    ["tight cost, wide pass", [0.95, 1.05], WIDE_PASS, "UNCLEAR", 8],
    ["wide cost, tight pass", WIDE_COST, [-3, 3], "UNCLEAR", 8],
  ])("%s", (_name, costCi, passCi, verdict, rule) => {
    expect(judgeEvidence(input(costCi, passCi))).toMatchObject({ verdict, rule });
  });
});

describe("intervals that touch a boundary don't count", () => {
  it.each<[string, Interval, Interval, EvidenceVerdict]>([
    ["pass from 0 is not better", WIDE_COST, [0, 10], "UNCLEAR"],
    ["pass up to 0 is not worse", WIDE_COST, [-10, 0], "UNCLEAR"],
    ["cost up to 1 is not cheaper", [0.8, 1], WIDE_PASS, "UNCLEAR"],
    ["cost from 1 is not dearer", [1, 1.2], WIDE_PASS, "UNCLEAR"],
    ["dearer with pass from 0 is not mixed", [1.01, 1.2], [0, 10], "COSTS MORE"],
    ["cheaper with pass up to 0 is not mixed", [0.8, 0.99], [-10, 0], "HELPS"],
    ["cost from 0.90 is not a dud", [0.9, 1.05], [-3, 3], "UNCLEAR"],
    ["cost up to 1.10 is not a dud", [0.95, 1.1], [-3, 3], "UNCLEAR"],
    ["pass from -5 is not a dud", [0.95, 1.05], [-5, 3], "UNCLEAR"],
    ["pass up to 5 is not a dud", [0.95, 1.05], [-3, 5], "UNCLEAR"],
    ["just inside every margin is a dud", [0.901, 1.099], [-4.9, 4.9], "DUD"],
    ["touching 1 and 0 can still be a dud", [1, 1.05], [0, 3], "DUD"],
  ])("%s", (_name, costCi, passCi, verdict) => {
    expect(judgeEvidence(input(costCi, passCi)).verdict).toBe(verdict);
  });
});

describe("one missing interval", () => {
  it.each<[string, Interval | null, Interval | null, EvidenceVerdict]>([
    ["cheaper alone", [0.8, 0.99], null, "HELPS"],
    ["dearer alone", [1.01, 1.2], null, "COSTS MORE"],
    ["better alone", null, [1, 10], "HELPS"],
    ["worse alone", null, [-10, -1], "HURTS"],
    ["a tight cost interval alone is not a dud", [0.95, 1.05], null, "UNCLEAR"],
    ["a tight pass interval alone is not a dud", null, [-3, 3], "UNCLEAR"],
  ])("%s", (_name, costCi, passCi, verdict) => {
    expect(judgeEvidence(input(costCi, passCi)).verdict).toBe(verdict);
  });

  it("says when pass rate wasn't measured, so the text can too", () => {
    expect(judgeEvidence(input([1.01, 1.2], null, { pass: null }))).toEqual({
      verdict: "COSTS MORE",
      rule: 6,
      passMeasured: false,
    });
    expect(judgeEvidence(input([1.01, 1.2], null)).passMeasured).toBe(true);
  });
});

describe("mixedDirection", () => {
  it.each<[Interval, Interval, string | null]>([
    [[1.1, 1.3], [5, 15], "better but dearer"],
    [[0.7, 0.9], [-15, -5], "worse but cheaper"],
    [[1.1, 1.3], [-15, -5], null],
    [[0.7, 0.9], [5, 15], null],
  ])("cost %j, pass %j: the direction of a MIXED result is %s", (costCi, passCi, direction) => {
    expect(mixedDirection(input(costCi, passCi))).toBe(direction);
  });
});
