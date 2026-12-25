import { describe, expect, it } from "vitest";
import type { Interval } from "../../src/evidence/schemas.js";
import { judgePlugin, modelFamily } from "../../src/verdict/combine.js";
import type { VerdictInput } from "../../src/verdict/verdict.js";

const OPUS = "claude-opus-5-5";

function evidence(model: string, costCi: Interval, passCi: Interval = [-10, 10]): VerdictInput {
  return {
    comparator: "none",
    setup: { model },
    sample: { tasks: 15, runsPlugin: 30, runsComparator: 30 },
    cost: { ratio: 1, ci95: costCi },
    pass: { diffPp: 0, ciPp95: passCi },
  };
}

const cheaper = (model: string) => evidence(model, [0.8, 0.95]);
const dearer = (model: string) => evidence(model, [1.05, 1.2]);
const unclear = (model: string) => evidence(model, [0.8, 1.2]);

describe("judgePlugin", () => {
  const untested = [{ model: null, modelMatch: null, verdict: "UNTESTED", conditions: [], deciding: [] }];

  it.each([["known", OPUS], ["unknown", undefined]])(
    "is UNTESTED with no evidence, or only placebo evidence, when the model is %s",
    (_name, userModel) => {
      const placebo: VerdictInput = { ...cheaper(OPUS), comparator: "placebo" };
      expect(judgePlugin([], userModel)).toEqual(untested);
      expect(judgePlugin([placebo], userModel)).toEqual(untested);
    },
  );

  it("never lets a placebo comparison affect the verdict", () => {
    const placebo: VerdictInput = { ...cheaper(OPUS), comparator: "placebo" };
    const none = dearer(OPUS);
    expect(judgePlugin([placebo, none], OPUS)).toEqual([
      { model: OPUS, modelMatch: "exact", verdict: "COSTS MORE", conditions: [], deciding: [none] },
    ]);
  });

  describe("with evidence for the user's exact model", () => {
    it("returns only that model's verdict", () => {
      const exact = dearer(OPUS);
      const others = [cheaper("claude-sonnet-5"), cheaper("claude-opus-5")];
      expect(judgePlugin([...others, exact], OPUS)).toEqual([
        { model: OPUS, modelMatch: "exact", verdict: "COSTS MORE", conditions: [], deciding: [exact] },
      ]);
    });

    it("keeps UNCLEAR over a clear result for another model", () => {
      expect(judgePlugin([unclear(OPUS), cheaper("claude-sonnet-5")], OPUS)).toMatchObject([
        { model: OPUS, verdict: "UNCLEAR" },
      ]);
    });

    it("ignores UNCLEAR results when a clearer one exists", () => {
      const clear = dearer(OPUS);
      expect(judgePlugin([unclear(OPUS), clear], OPUS)).toMatchObject([
        { verdict: "COSTS MORE", conditions: [], deciding: [clear] },
      ]);
    });

    it("is CONFLICTING when clear results disagree, and lists them", () => {
      const a = cheaper(OPUS);
      const b = dearer(OPUS);
      expect(judgePlugin([a, unclear(OPUS), b], OPUS)).toEqual([
        { model: OPUS, modelMatch: "exact", verdict: "CONFLICTING", conditions: [], deciding: [a, b] },
      ]);
    });
  });

  describe("with MIXED results", () => {
    const betterButDearer = (model: string) => evidence(model, [1.1, 1.3], [5, 15]);
    const worseButCheaper = (model: string) => evidence(model, [0.7, 0.9], [-15, -5]);

    it("is CONFLICTING when they are opposite on the same exact model", () => {
      const a = betterButDearer(OPUS);
      const b = worseButCheaper(OPUS);
      for (const list of [[a, b], [b, unclear(OPUS), a]]) {
        const deciding = list.filter((item) => item === a || item === b);
        expect(judgePlugin(list, OPUS)).toMatchObject([{ verdict: "CONFLICTING", deciding }]);
      }
    });

    it.each([
      ["better but dearer", betterButDearer],
      ["worse but cheaper", worseButCheaper],
    ])("stays MIXED when all are %s", (_, make) => {
      const list = [make(OPUS), make(OPUS)];
      expect(judgePlugin(list, OPUS)).toMatchObject([{ verdict: "MIXED", deciding: list }]);
    });

    it("isn't CONFLICTING when they are opposite on different models", () => {
      const list = [betterButDearer(OPUS), worseButCheaper("claude-opus-5")];
      expect(judgePlugin(list)).toMatchObject([
        { model: "claude-opus-5", verdict: "MIXED" },
        { model: OPUS, verdict: "MIXED" },
      ]);
    });

    it("still conflicts with any other clear verdict", () => {
      expect(judgePlugin([betterButDearer(OPUS), dearer(OPUS)], OPUS)).toMatchObject([
        { verdict: "CONFLICTING" },
      ]);
    });
  });

  describe("with evidence for other models only", () => {
    it("returns one labelled verdict per model, same family first", () => {
      const sonnet = cheaper("claude-sonnet-5");
      const haiku = unclear("claude-haiku-5-5");
      const opus = dearer("claude-opus-5");
      expect(judgePlugin([sonnet, haiku, opus], OPUS)).toEqual([
        { model: "claude-opus-5", modelMatch: "family", verdict: "COSTS MORE", conditions: [], deciding: [opus] },
        { model: "claude-haiku-5-5", modelMatch: "other", verdict: "UNCLEAR", conditions: [], deciding: [haiku] },
        { model: "claude-sonnet-5", modelMatch: "other", verdict: "HELPS", conditions: [], deciding: [sonnet] },
      ]);
    });

    it("does not call two models of one family CONFLICTING", () => {
      const list = [cheaper("claude-opus-5"), dearer("claude-opus-4")];
      expect(judgePlugin(list, OPUS)).toMatchObject([
        { model: "claude-opus-4", modelMatch: "family", verdict: "COSTS MORE" },
        { model: "claude-opus-5", modelMatch: "family", verdict: "HELPS" },
      ]);
    });
  });

  describe("when the user's model isn't known", () => {
    it("returns one verdict per model, not CONFLICTING", () => {
      const sonnet = cheaper("claude-sonnet-5");
      const opus = dearer(OPUS);
      expect(judgePlugin([sonnet, opus])).toEqual([
        { model: OPUS, modelMatch: null, verdict: "COSTS MORE", conditions: [], deciding: [opus] },
        { model: "claude-sonnet-5", modelMatch: null, verdict: "HELPS", conditions: [], deciding: [sonnet] },
      ]);
    });

    it("is CONFLICTING only for the model whose clear results disagree", () => {
      const list = [cheaper(OPUS), cheaper("claude-sonnet-5"), dearer(OPUS)];
      expect(judgePlugin(list)).toMatchObject([
        { model: OPUS, verdict: "CONFLICTING", conditions: [], deciding: [list[0], list[2]] },
        { model: "claude-sonnet-5", verdict: "HELPS" },
      ]);
    });

    it("ignores UNCLEAR only in favour of a clear result for the same model", () => {
      expect(judgePlugin([unclear(OPUS), cheaper("claude-sonnet-5")])).toMatchObject([
        { model: OPUS, verdict: "UNCLEAR" },
        { model: "claude-sonnet-5", verdict: "HELPS" },
      ]);
    });
  });

  it("doesn't depend on the order of the models in the input", () => {
    const list = [cheaper("claude-sonnet-5"), dearer("claude-opus-5"), unclear("claude-haiku-5-5")];
    const reversed = [...list].reverse();
    expect(judgePlugin(reversed)).toEqual(judgePlugin(list));
    expect(judgePlugin(reversed, OPUS)).toEqual(judgePlugin(list, OPUS));
  });
});

describe("conditions", () => {
  const limited = (item: VerdictInput, condition: string): VerdictInput => ({ ...item, condition });

  it("come with the verdict they limit, once each", () => {
    const a = limited(dearer(OPUS), "made-up mode only");
    const b = limited(dearer(OPUS), "another limit");
    expect(judgePlugin([a, b, a, dearer(OPUS)], OPUS)).toMatchObject([
      { verdict: "COSTS MORE", conditions: ["another limit", "made-up mode only"] },
    ]);
  });

  it("come with UNCLEAR and CONFLICTING too", () => {
    const a = limited(cheaper(OPUS), "made-up mode only");
    expect(judgePlugin([limited(unclear(OPUS), "made-up mode only")])).toMatchObject([
      { verdict: "UNCLEAR", conditions: ["made-up mode only"] },
    ]);
    expect(judgePlugin([a, dearer(OPUS)])).toMatchObject([
      { verdict: "CONFLICTING", conditions: ["made-up mode only"] },
    ]);
  });

  it("are left out when their evidence didn't decide the verdict", () => {
    const placebo: VerdictInput = { ...cheaper(OPUS), comparator: "placebo", condition: "x" };
    const list = [placebo, limited(unclear(OPUS), "y"), dearer(OPUS)];
    expect(judgePlugin(list, OPUS)).toMatchObject([{ verdict: "COSTS MORE", conditions: [] }]);
  });
});

describe("modelFamily", () => {
  it.each([
    ["claude-opus-5-5", "opus"],
    ["claude-3-5-sonnet-20241022", "sonnet"],
    ["opus", "opus"],
    ["claude", null],
    ["", null],
  ])("%s -> %s", (model, family) => {
    expect(modelFamily(model)).toBe(family);
  });

  it("does not treat two unrecognised models as one family", () => {
    expect(judgePlugin([cheaper("claude-9")], "claude-8")).toMatchObject([
      { modelMatch: "other" },
    ]);
  });
});
