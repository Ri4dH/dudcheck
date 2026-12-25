import { readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { validateData } from "../../scripts/lib/validate-data.js";
import { ARM_FACTS, type ArmFacts } from "../../scripts/skill-bench/arm-facts.js";
import { convertStudy } from "../../scripts/skill-bench/convert.js";
import { importSkillBench } from "../../scripts/skill-bench/import.js";
import { SOURCE_COMMIT, STUDY_ID } from "../../scripts/skill-bench/source.js";
import { judgeEvidence } from "../../src/verdict/verdict.js";
import { tempDir } from "./fixtures/temp-dir.js";

// Everything in the fixtures is made up.
const size = { n_tasks: 10, n_runs_a: 21, n_runs_b: 21 };

const rowFixture = (arm: string) => ({
  arm,
  runs: 21,
  trigger_rate: 1,
  resolve_rate: 20 / 21,
  vs: {
    none: {
      metric: "cost_usd",
      kind: "ratio",
      ...size,
      mean_a: 0.02,
      mean_b: 0.01,
      estimate: 1.23456,
      ci_low: 1.11149,
      ci_high: 1.45678,
      p_holm: 0.01234,
    },
  },
  guardrail: {
    metric: "resolved",
    kind: "diff",
    ...size,
    mean_a: 20 / 21,
    mean_b: 1,
    estimate: -0.1,
    ci_low: -0.3,
    ci_high: 0,
  },
});

const empty = { repo: null, commit: null, path: null, text: null, env: null };

const fixture = () => ({
  leaderboard: {
    primary_metric: "cost_usd",
    rows: [rowFixture("beta"), rowFixture("alpha"), { ...rowFixture("extra") }],
  },
  manifest: {
    created_at: "2030-01-02T03:04:05+00:00",
    agent: {
      name: "claude-code",
      version: "9.9.9 (Claude Code)",
      model: "made-up-model-1",
      effort: null as string | null,
    },
    arms: {
      none: { ...empty, kind: "none", description: "ignored" },
      alpha: {
        ...empty,
        kind: "plugin",
        repo: "Alpha-Owner/alpha",
        commit: "a".repeat(40),
        env: { ALPHA_MODE: "on" },
      },
      beta: {
        ...empty,
        kind: "memory",
        repo: "beta-owner/beta",
        commit: "b".repeat(40),
        path: "CLAUDE.md",
      },
    },
  },
  facts: {
    beta: {
      name: "beta",
      repo: "beta-owner/beta",
      commit: "b".repeat(40),
      pluginNames: [],
      notTested: { pluginNames: ["beta"], repos: ["beta-owner/beta"], reason: "Made up." },
      testedVersion: null,
      path: "CLAUDE.md",
      env: null,
      confirmedFrom: [`https://github.com/beta-owner/beta/blob/${"b".repeat(40)}/CLAUDE.md`],
      notes: [],
    },
    alpha: {
      name: "alpha",
      repo: "Alpha-Owner/alpha",
      commit: "a".repeat(40),
      pluginNames: ["alpha"],
      testedVersion: "1.0.0",
      path: null,
      env: { ALPHA_MODE: "on" },
      confirmedFrom: [`https://github.com/Alpha-Owner/alpha/blob/${"a".repeat(40)}/README.md`],
      notes: ["A note about alpha."],
    },
  } satisfies Record<string, ArmFacts>,
});

type Fixture = ReturnType<typeof fixture>;

const convertWith = (edit: (input: Fixture, alpha: ReturnType<typeof rowFixture>) => void) => {
  const input = fixture();
  const alpha = input.leaderboard.rows[1];
  if (alpha === undefined) throw new Error("no alpha");
  edit(input, alpha);
  return convertStudy(input);
};

describe("convertStudy", () => {
  it("imports the arms with facts, in a fixed order, and skips the rest", () => {
    const { plugins, evidence } = convertStudy(fixture());
    expect(plugins.map(({ id }) => id)).toEqual(["alpha-owner--alpha", "beta-owner--beta"]);
    expect(evidence.map(({ pluginId, comparator }) => [pluginId, comparator])).toEqual([
      ["alpha-owner--alpha", "none"],
      ["beta-owner--beta", "none"],
    ]);
    expect(plugins[1]).toMatchObject({ pluginNames: [], notTested: { pluginNames: ["beta"] } });
  });

  it("takes the numbers and the setup from the source, rounded", () => {
    const [alpha] = convertStudy(fixture()).evidence;
    expect(alpha).toMatchObject({
      study: { sourceCommit: SOURCE_COMMIT, date: "2030-01-02", relationship: "independent" },
      subject: { commit: "a".repeat(40), version: "1.0.0" },
      setup: { agentVersion: "9.9.9", model: "made-up-model-1", effort: null },
      sample: { tasks: 10, runsPlugin: 21, runsComparator: 21 },
      cost: { ratio: 1.235, ci95: [1.111, 1.457] },
    });
    expect(alpha?.notes).toContain("A note about alpha.");
    expect(alpha?.notes.join(" ")).toContain("p-value for the cost difference is 0.012.");
  });

  it("gives pass rates per task, to agree with the published difference", () => {
    // Per run, the pass rate would be 0.952, and the difference -4.8 points.
    expect(convertStudy(fixture()).evidence[0]?.pass).toEqual({
      plugin: 0.9,
      comparator: 1,
      diffPp: -10,
      ciPp95: [-30, 0],
    });
  });

  it("says that an interval without width proves nothing", () => {
    const { evidence } = convertWith((_input, alpha) => {
      alpha.resolve_rate = 1;
      Object.assign(alpha.guardrail, { mean_a: 1, estimate: 0, ci_low: 0, ci_high: 0 });
    });
    expect(evidence[0]?.notes.join(" ")).toContain("the interval has no width");
    expect(evidence[1]?.notes.join(" ")).not.toContain("the interval has no width");
  });
});

describe("convertStudy stops", () => {
  it.each<[string, Parameters<typeof convertWith>[0], RegExp]>([
    ["a run without the plugin failed", (_, a) => (a.guardrail.mean_b = 0.9), /per task is unknown/],
    ["the plugin wasn't always active", (_, a) => (a.trigger_rate = 0.5), /active in every run/],
    ["cost and pass rate differ in runs", (_, a) => (a.guardrail.n_runs_b = 20), /same runs/],
    ["the control arm had something", ({ manifest }) => (manifest.arms.none.kind = "memory"), /"none" isn't empty/],
    ["another commit was tested", ({ manifest }) => (manifest.arms.alpha.commit = "c".repeat(40)), /alpha: .*arm-facts/],
    ["another setting was used", ({ facts }) => (facts.alpha.env.ALPHA_MODE = "off"), /alpha: .*arm-facts/],
    ["a fact has no source", ({ facts }) => (facts.alpha.confirmedFrom = []), /alpha: confirmedFrom/],
    ["an arm is missing", ({ leaderboard }) => leaderboard.rows.splice(1, 1), /alpha: must be exactly once/],
    ["a value is missing", (_, a) => Reflect.deleteProperty(a.vs.none, "ci_low"), /vs\.none\.ci_low/],
    ["rounding would change the verdict", (_, a) => (a.vs.none.ci_low = 1.0004), /change the verdict/],
  ])("when %s", (_name, edit, message) => {
    expect(() => convertWith(edit)).toThrow(message);
  });
});

describe("importSkillBench", () => {
  it("downloads only pinned files and writes one file per plugin and comparison", async () => {
    const { leaderboard, manifest, facts } = fixture();
    const fetch: typeof globalThis.fetch = (input) => {
      const url = input instanceof Request ? input.url : input.toString();
      if (!url.includes(SOURCE_COMMIT)) return Promise.reject(new Error("not pinned"));
      return Promise.resolve(Response.json(url.endsWith("manifest.json") ? manifest : leaderboard));
    };
    const dataDir = tempDir();
    await importSkillBench({ dataDir, facts, fetch });
    await importSkillBench({ dataDir, facts, fetch });
    expect(readdirSync(join(dataDir, "plugins")).sort()).toEqual([
      "alpha-owner--alpha.json",
      "beta-owner--beta.json",
    ]);
    expect(readdirSync(join(dataDir, "evidence", "alpha-owner--alpha"))).toEqual([
      "skill-bench-v1--made-up-model-1--none.json",
    ]);
  });
});

describe("the skill-bench files in data/", () => {
  const dataDir = fileURLToPath(new URL("../../data/", import.meta.url));
  const { plugins, evidence } = validateData(dataDir);
  const files = evidence.filter(({ study }) => study.id === STUDY_ID);

  // Copied by hand from results/v1-haiku/leaderboard.json at the pinned commit.
  it.each([
    ["juliusbrussee--caveman", 1.012, [0.931, 1.094], 0.986, -1.4, [-5.6, 0], "UNCLEAR"],
    ["dietrichgebert--ponytail", 1.014, [0.937, 1.099], 0.972, -2.8, [-8.3, 0], "UNCLEAR"],
    ["multica-ai--andrej-karpathy-skills", 1.068, [0.984, 1.162], 1, 0, [0, 0], "UNCLEAR"],
    ["obra--superpowers", 1.184, [1.078, 1.305], 0.972, -2.8, [-8.3, 0], "COSTS MORE"],
  ])("has %s with the published numbers", (id, ratio, ci95, plugin, diffPp, ciPp95, verdict) => {
    const item = files.find(({ pluginId }) => pluginId === id);
    if (item === undefined) throw new Error(`no evidence for ${id}`);
    expect(item).toMatchObject({
      setup: { agentVersion: "2.1.304", model: "claude-haiku-5-5", effort: null },
      comparator: "none",
      sample: { tasks: 36, runsPlugin: 58, runsComparator: 58 },
      cost: { ratio, ci95 },
      pass: { plugin, comparator: 1, diffPp, ciPp95 },
    });
    expect(judgeEvidence(item).verdict).toBe(verdict);
  });

  it("has nothing else, and never gives the karpathy plugin a verdict", () => {
    expect(files).toHaveLength(Object.keys(ARM_FACTS).length);
    const karpathy = plugins.find(({ id }) => id === "multica-ai--andrej-karpathy-skills");
    expect(karpathy?.pluginNames).toEqual([]);
  });
});
