import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { convertStudy } from "../../scripts/gstack-evals/convert.js";
import { importGstackEvals } from "../../scripts/gstack-evals/import.js";
import { PACK_FACTS, type PackFacts } from "../../scripts/gstack-evals/pack-facts.js";
import { SOURCE_COMMIT, STUDY_ID } from "../../scripts/gstack-evals/source.js";
import { validateData } from "../../scripts/lib/validate-data.js";
import { judgeEvidence } from "../../src/verdict/verdict.js";
import { tempDir } from "./fixtures/temp-dir.js";

// Everything in the fixtures is made up.
const COMMIT = "a".repeat(40);
const HOMES = { none: "0".repeat(64), alpha: "1".repeat(64) };

const armFixture = (cls: "O" | "B", arm: string, mean: number, units: number) => ({
  class: cls,
  arm,
  cell: { units },
  dollars: { total: mean * units, mean, per_verified_fix: mean * 2 },
});

const testFixture = (label: string, n: number, a: number, b: number, ci95: number[]) => ({
  label,
  test: { n, a_rate: a / n, b_rate: b / n, delta: (b - a) / n, ci95 },
});

const recordFixture = (arm: keyof typeof HOMES, cost_usd: number) => ({
  arm,
  stage: "stage2",
  model: "made-up-model-1",
  cost_usd,
  claude_version: "9.9.9 (Claude Code)",
  home_tree_sha256: HOMES[arm],
  exposure: { loaded: arm !== "none", markers: arm === "none" ? [] : ["command:/alpha:go"] },
});

const pinFixture = (arm: keyof typeof HOMES, pins: { repo: string; sha: string; version: string }[]) => ({
  arm,
  pins,
  home_tree_sha256: HOMES[arm],
  claude_code_version: "9.9.9",
});

const fixture = () => ({
  analysis: {
    schema: "h2h-analysis.v1",
    stage: "stage2",
    arms: [
      armFixture("O", "none", 0.2, 30),
      armFixture("O", "alpha", 0.25, 30),
      armFixture("B", "none", 0.1, 10),
      armFixture("B", "alpha", 0.3, 10),
    ],
    none_vs_pack: [
      testFixture("O: alpha minus none", 29, 20, 18, [-0.2, 0.07123]),
      testFixture("B: alpha minus none", 10, 5, 6, [-0.1, 0.3]),
    ],
  },
  pins: {
    arms: [
      pinFixture("none", []),
      pinFixture("alpha", [{ repo: "Alpha-Owner/tools", sha: COMMIT, version: "1.2.3" }]),
    ],
  },
  records: [
    ...Array.from({ length: 30 }, () => [recordFixture("none", 0.2), recordFixture("alpha", 0.25)]),
    ...Array.from({ length: 10 }, () => [recordFixture("none", 0.1), recordFixture("alpha", 0.3)]),
  ].flat(),
  facts: {
    alpha: {
      id: "alpha-owner--tools--alpha",
      name: "alpha",
      repo: "Alpha-Owner/tools",
      commit: COMMIT,
      pluginNames: ["alpha"],
      testedVersion: "1.2.3",
      activation: "forced",
      condition: "each task started with /alpha:go",
      markers: { "command:/alpha:go": 40 },
      confirmedFrom: [`https://github.com/Alpha-Owner/tools/blob/${COMMIT}/alpha/plugin.json`],
      notes: ["A note about alpha."],
    },
  } as Record<string, PackFacts>,
});

type Fixture = ReturnType<typeof fixture>;

/** The item, or an error, so that an edit in a test can't miss silently. */
function at<T>(items: T[], index: number): T {
  const item = items[index];
  if (item === undefined) throw new Error(`no item ${String(index)}`);
  return item;
}

function convertWith(edit: (input: Fixture) => void) {
  const input = fixture();
  edit(input);
  return convertStudy(input);
}

describe("convertStudy", () => {
  it("takes the numbers and the setup from the source, rounded", () => {
    const { plugins, evidence } = convertStudy(fixture());
    expect(plugins).toMatchObject([
      { id: "alpha-owner--tools--alpha", repo: "alpha-owner/tools", pluginNames: ["alpha"] },
    ]);
    expect(evidence).toHaveLength(1);
    expect(evidence[0]).toMatchObject({
      study: { sourceCommit: SOURCE_COMMIT, relationship: "competitor" },
      subject: { commit: COMMIT, version: "1.2.3" },
      setup: { agentVersion: "9.9.9", model: "made-up-model-1", effort: null, activation: "forced" },
      comparator: "none",
      condition: "each task started with /alpha:go",
      pass: { plugin: 0.621, comparator: 0.69, diffPp: -6.9, ciPp95: [-20, 7.1] },
    });
  });

  it("counts only the tasks that were scored in both arms", () => {
    expect(at(convertStudy(fixture()).evidence, 0).sample).toEqual({
      tasks: 29,
      runsPlugin: 29,
      runsComparator: 29,
    });
  });

  it("divides the average costs, and never makes up an interval", () => {
    expect(at(convertStudy(fixture()).evidence, 0).cost).toEqual({ ratio: 1.25, ci95: null });
  });

  it("describes the security fixes in a note and doesn't pool them", () => {
    const notes = at(convertStudy(fixture()).evidence, 0).notes;
    expect(notes[0]).toBe("A note about alpha.");
    expect(notes.join(" ")).toContain(
      "60.0% passed with the plugin and 50.0% without, a difference of +10.0 points [-10.0, +30.0]",
    );
    expect(notes.join(" ")).toContain("$0.300 with it and $0.100 without");
  });

  it("leaves out the condition if there is none", () => {
    const { evidence } = convertWith(({ facts }) => {
      delete at(Object.values(facts), 0).condition;
    });
    expect(evidence[0]).not.toHaveProperty("condition");
  });
});

describe("convertStudy stops", () => {
  const alpha = ({ facts }: Fixture) => at(Object.values(facts), 0);
  it.each<[string, (input: Fixture) => void, RegExp]>([
    ["the control had a plugin", ({ pins }) => at(pins.arms, 0).pins.push({ repo: "x/y", sha: COMMIT, version: "1" }), /"none" isn't empty/],
    ["the control loaded something", ({ records }) => at(records, 0).exposure.markers.push("x"), /"none" isn't empty/],
    ["another commit was tested", (input) => (alpha(input).commit = "c".repeat(40)), /alpha: .*pack-facts/],
    ["another version was tested", (input) => (alpha(input).testedVersion = "2.0.0"), /alpha: .*pack-facts/],
    ["a session had another setup", ({ records }) => (at(records, 1).home_tree_sha256 = "f".repeat(64)), /alpha: .*installed/],
    ["a session had another model", ({ records }) => (at(records, 1).model = "other"), /one model/],
    ["a session had another version", ({ records }) => (at(records, 1).claude_version = "1.0.0 (Claude Code)"), /one model/],
    ["the plugin didn't load", ({ records }) => (at(records, 1).exposure.loaded = false), /alpha: .*load/],
    ["it was started in another way", ({ records }) => (at(records, 1).exposure.markers = []), /alpha: .*command:\/alpha:go/],
    ["sessions are missing", ({ records }) => records.splice(1, 1), /alpha: .*sessions/],
    ["the costs disagree", ({ records }) => (at(records, 1).cost_usd = 5), /alpha: .*cost/],
    ["a comparison is missing", ({ analysis }) => analysis.none_vs_pack.pop(), /B: alpha minus none/],
    ["an arm is listed twice", ({ analysis }) => analysis.arms.push(at(analysis.arms, 1)), /O alpha: must be exactly once/],
    ["it isn't the main stage", ({ analysis }) => (analysis.stage = "stage1"), /stage/],
    ["a fact has no source", (input) => (alpha(input).confirmedFrom = []), /alpha: confirmedFrom/],
    ["rounding would change the verdict", ({ analysis }) => (at(analysis.none_vs_pack, 0).test.ci95 = [-0.2, -0.0004]), /change the verdict/],
  ])("when %s", (_name, edit, message) => {
    expect(() => convertWith(edit)).toThrow(message);
  });
});

describe("importGstackEvals", () => {
  it("downloads only pinned files, and a second run changes nothing", async () => {
    const { analysis, pins, records, facts } = fixture();
    const fetch: typeof globalThis.fetch = (input) => {
      const url = input instanceof Request ? input.url : input.toString();
      if (!url.includes(SOURCE_COMMIT)) return Promise.reject(new Error("not pinned"));
      if (url.endsWith(".jsonl")) {
        return Promise.resolve(new Response(records.map((line) => `${JSON.stringify(line)}\n`).join("")));
      }
      return Promise.resolve(Response.json(url.endsWith("arms-pins.json") ? pins : analysis));
    };
    const dataDir = tempDir();
    const folder = join(dataDir, "evidence", "alpha-owner--tools--alpha");
    await importGstackEvals({ dataDir, facts, fetch });
    const files = readdirSync(folder);
    expect(files).toEqual([`${STUDY_ID}--made-up-model-1--none.json`]);
    const before = readFileSync(join(folder, at(files, 0)), "utf8");
    await importGstackEvals({ dataDir, facts, fetch });
    expect(readFileSync(join(folder, at(files, 0)), "utf8")).toBe(before);
    expect(readdirSync(join(dataDir, "plugins"))).toEqual(["alpha-owner--tools--alpha.json"]);
  });
});

describe("the gstack-evals files in data/", () => {
  const dataDir = fileURLToPath(new URL("../../data/", import.meta.url));
  const { plugins, evidence } = validateData(dataDir);
  const files = evidence.filter(({ study }) => study.id === STUDY_ID);

  // Copied by hand from stage2-analysis.json at the pinned commit. The ratios are 0.36737695,
  // 0.50384048 and 0.48550971, each divided by 0.38491457.
  it.each([
    ["obra--superpowers", 0.954, 0.606, -1, [-8.2, 6.2], "installed-as-documented"],
    ["addyosmani--agent-skills", 1.309, 0.606, -1, [-6.3, 4.1], "forced"],
    ["cursor--plugins--pstack", 1.261, 0.556, -6.1, [-12.9, 0], "installed-as-documented"],
  ])("has %s with the published numbers", (id, ratio, plugin, diffPp, ciPp95, activation) => {
    const item = files.find(({ pluginId }) => pluginId === id);
    if (item === undefined) throw new Error(`no evidence for ${id}`);
    expect(item).toMatchObject({
      study: { relationship: "competitor" },
      setup: { agentVersion: "2.1.325", model: "claude-opus-5-5", effort: null, activation },
      comparator: "none",
      sample: { tasks: 99, runsPlugin: 99, runsComparator: 99 },
      cost: { ratio, ci95: null },
      pass: { plugin, comparator: 0.616, diffPp, ciPp95 },
    });
    expect(judgeEvidence(item).verdict).toBe("UNCLEAR");
  });

  it("has nothing else, and names pstack as its manifest does", () => {
    expect(files).toHaveLength(Object.keys(PACK_FACTS).length);
    const pstack = plugins.find(({ id }) => id === "cursor--plugins--pstack");
    expect(pstack).toMatchObject({ repo: "cursor/plugins", pluginNames: ["pstack"] });
  });

  it("says next to the verdict when every task began with a typed command", () => {
    const conditions = files.map(({ pluginId, condition }) => [pluginId, condition !== undefined]);
    expect(Object.fromEntries(conditions)).toEqual({
      "addyosmani--agent-skills": true,
      "cursor--plugins--pstack": true,
      "obra--superpowers": false,
    });
  });
});
