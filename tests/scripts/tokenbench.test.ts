import { readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { validateData } from "../../scripts/lib/validate-data.js";
import { convertStudy } from "../../scripts/tokenbench/convert.js";
import { importTokenBench } from "../../scripts/tokenbench/import.js";
import { SOURCE_COMMIT, STUDY_ID } from "../../scripts/tokenbench/source.js";
import { TOOL_FACTS, type ToolFacts } from "../../scripts/tokenbench/tool-facts.js";
import { judgeEvidence } from "../../src/verdict/verdict.js";
import { tempDir } from "./fixtures/temp-dir.js";

// Everything in the fixtures is made up.
const costRow = (condition: string) => ({
  condition,
  tasks: 12,
  runs: 24,
  graded_runs: 24,
  successes: 20,
  savings_pct: -12.3,
  change_ci_low: 4.5,
  change_ci_high: 20.1,
  set_savings: { short: -10, pro: -15, custom: 0 },
});

const passRow = (condition: string, success_rate: number) => ({
  condition,
  success_rate,
  graded_runs: 24,
  set_success: { short: 90, pro: 80, custom: 50 },
});

const template = [
  "claude", "--print", "--disable-slash-commands",
  "--model", "made-up-model-1", "--effort", "low",
];

const fixture = () => ({
  results: {
    baseline: "__baseline__",
    all_view: true,
    set_tested: "Made up. Tested in Claude Code 9.9.9. Tool versions: alpha 1.0.0.",
    leaderboards: {
      cost: [
        costRow("made_up_other"),
        costRow("made_up_alpha"),
        {
          condition: "__baseline__",
          tasks: 12,
          runs: 24,
          graded_runs: 24,
          successes: 21,
          savings_pct: 0,
          set_savings: { short: 0, pro: 0, custom: 0 },
        },
      ],
      quality: [passRow("__baseline__", 80), passRow("made_up_alpha", 76.5)],
    },
  },
  agents: {
    baseline: { command_template: [...template], env: {} as Record<string, string> },
    alpha: {
      command_template: [...template, "--plugin-dir", "<PLUGIN_CACHE>/alpha/alpha/1.0.0"],
      env: { ALPHA_MODE: "on" } as Record<string, string>,
    },
  },
  facts: {
    alpha: {
      condition: "made_up_alpha",
      agentFile: "alpha.json",
      name: "alpha",
      repo: "Alpha-Owner/alpha",
      commit: "a".repeat(40),
      pluginNames: ["alpha"],
      testedVersion: "1.0.0",
      pluginDir: "<PLUGIN_CACHE>/alpha/alpha/1.0.0",
      env: { ALPHA_MODE: "on" },
      repeatedRuns: 3,
      repeatedCost: 30,
      confirmedFrom: [`https://github.com/Alpha-Owner/alpha/blob/${"a".repeat(40)}/README.md`],
      notes: ["A note about alpha."],
    },
  } satisfies Record<string, ToolFacts>,
});

type Fixture = ReturnType<typeof fixture>;

const convertWith = (edit: (input: Fixture) => unknown) => {
  const input = fixture();
  edit(input);
  return convertStudy(input);
};

const alphaCost = ({ results }: Fixture) => {
  const row = results.leaderboards.cost[1];
  if (row === undefined) throw new Error("no alpha");
  return row;
};

describe("convertStudy", () => {
  it("imports the tools with facts and skips the rest", () => {
    const { plugins, evidence } = convertStudy(fixture());
    expect(plugins.map(({ id }) => id)).toEqual(["alpha-owner--alpha"]);
    expect(evidence.map(({ pluginId }) => pluginId)).toEqual(["alpha-owner--alpha"]);
  });

  it("turns the published changes in percent into ratios, and invents no pass interval", () => {
    expect(convertStudy(fixture()).evidence[0]).toMatchObject({
      study: { id: STUDY_ID, sourceCommit: SOURCE_COMMIT, license: "CC-BY-4.0" },
      subject: { commit: "a".repeat(40), version: "1.0.0" },
      setup: { agentVersion: "9.9.9", model: "made-up-model-1", effort: "low" },
      sample: { tasks: 12, runsPlugin: 24, runsComparator: 24 },
      cost: { ratio: 1.123, ci95: [1.045, 1.201] },
      pass: { plugin: 0.765, comparator: 0.8, diffPp: -3.5, ciPp95: null },
    });
  });

  it("says next to every verdict that skills and commands were off", () => {
    expect(convertStudy(fixture()).evidence[0]?.condition).toMatch(/skills and slash commands/);
  });

  it("gives the results of each task set, and how many runs were repeated", () => {
    const notes = convertStudy(fixture()).evidence[0]?.notes.join("\n");
    expect(notes).toContain("A note about alpha.");
    expect(notes).toContain("cost +10.0%, 90.0% passed against 90.0%");
    expect(notes).toContain("cost 0.0%, 50.0% passed against 50.0%");
    expect(notes).toContain("20 of 24 runs passed with it, 21 of 24 without");
    expect(notes).toContain("3 with this plugin and 1 without");
  });
});

describe("convertStudy stops", () => {
  it.each<[string, (input: Fixture) => unknown, RegExp]>([
    ["the control had a setting", ({ agents }) => (agents.baseline.env = { X: "1" }), /control/],
    [
      "the control loaded something",
      ({ agents }) => agents.baseline.command_template.push("--plugin-dir", "x"),
      /control/,
    ],
    [
      "the plugin's command had another difference",
      ({ agents }) => agents.alpha.command_template.push("--append-system-prompt", "use alpha"),
      /alpha: .*tool-facts/,
    ],
    ["another setting was used", ({ agents }) => (agents.alpha.env = {}), /alpha: .*tool-facts/],
    [
      "skills weren't off",
      ({ agents }) => {
        for (const agent of Object.values(agents)) agent.command_template.splice(2, 1);
      },
      /disable-slash-commands/,
    ],
    ["another version was tested", ({ results }) => (results.set_tested = "Claude Code 9.9.9. alpha 2"), /alpha 1\.0\.0/],
    ["the Claude Code version is missing", ({ results }) => (results.set_tested = "alpha 1.0.0"), /Claude Code version/],
    ["some runs weren't graded", (input) => (alphaCost(input).graded_runs = 23), /same runs/],
    ["the arms differ in tasks", (input) => (alphaCost(input).tasks = 11), /same runs/],
    ["a tool is missing", ({ results }) => results.leaderboards.cost.splice(1, 1), /made_up_alpha: must be exactly once/],
    ["an interval is missing", (input) => Reflect.deleteProperty(alphaCost(input), "change_ci_low"), /no interval/],
    ["the sets aren't weighted equally", ({ results }) => (results.all_view = false), /all_view/],
    ["a fact has no source", ({ facts }) => (facts.alpha.confirmedFrom = []), /alpha: confirmedFrom/],
  ])("when %s", (_name, edit, message) => {
    expect(() => convertWith(edit)).toThrow(message);
  });
});

describe("importTokenBench", () => {
  it("downloads only pinned files, and a second run changes nothing", async () => {
    const { results, agents, facts } = fixture();
    const fetch: typeof globalThis.fetch = (input) => {
      const url = input instanceof Request ? input.url : input.toString();
      if (!url.includes(SOURCE_COMMIT)) return Promise.reject(new Error("not pinned"));
      if (url.endsWith("results_all.json")) return Promise.resolve(Response.json(results));
      return Promise.resolve(
        Response.json(url.endsWith("/alpha.json") ? agents.alpha : agents.baseline),
      );
    };
    const dataDir = tempDir();
    const first = await importTokenBench({ dataDir, facts, fetch });
    expect(await importTokenBench({ dataDir, facts, fetch })).toEqual(first);
    expect(readdirSync(join(dataDir, "evidence", "alpha-owner--alpha"))).toEqual([
      `${STUDY_ID}--made-up-model-1--none.json`,
    ]);
  });
});

describe("the TokenBench files in data/", () => {
  const dataDir = fileURLToPath(new URL("../../data/", import.meta.url));
  const files = validateData(dataDir).evidence.filter(({ study }) => study.id === STUDY_ID);

  // Copied by hand from results/results_all.json at the pinned commit.
  it.each([
    ["dietrichgebert--ponytail", 0.817, [0.782, 0.857], 0.776, -3.5, "HELPS"],
    ["juliusbrussee--caveman", 1.077, [0.956, 1.231], 0.801, -1, "UNCLEAR"],
  ])("has %s with the published numbers", (id, ratio, ci95, plugin, diffPp, verdict) => {
    const item = files.find(({ pluginId }) => pluginId === id);
    if (item === undefined) throw new Error(`no evidence for ${id}`);
    expect(item).toMatchObject({
      setup: { agentVersion: "2.1.293", model: "claude-sonnet-5-5", effort: "high" },
      comparator: "none",
      sample: { tasks: 71, runsPlugin: 142, runsComparator: 142 },
      cost: { ratio, ci95 },
      pass: { plugin, comparator: 0.811, diffPp, ciPp95: null },
    });
    expect(judgeEvidence(item).verdict).toBe(verdict);
  });

  it("has nothing else", () => {
    expect(files).toHaveLength(Object.keys(TOOL_FACTS).length);
  });
});
