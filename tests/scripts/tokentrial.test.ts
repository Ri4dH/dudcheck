import { readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { validateData } from "../../scripts/lib/validate-data.js";
import { convertStudy } from "../../scripts/tokentrial/convert.js";
import type { ArmFacts } from "../../scripts/tokentrial/facts.js";
import { importTokentrial } from "../../scripts/tokentrial/import.js";
import { SOURCE_COMMIT, STUDY_ID } from "../../scripts/tokentrial/source.js";
import { judgeEvidence } from "../../src/verdict/verdict.js";
import { tempDir } from "./fixtures/temp-dir.js";

// Everything in the fixtures is made up: 5 tasks with 4 runs per arm.
const TASKS = ["t1", "t2", "t3", "t4", "t5"];

const recordFixture = (arm: string, task: string, repeat: number, cost: number) => ({
  run_id: `${task}__${arm}__r${String(repeat)}`,
  task,
  arm,
  // One run with the plugin fails.
  solved: !(arm === "alpha" && task === "t1" && repeat === 0),
  model: "made-up-model-1",
  cost_usd: { total: cost },
  usage_aux: {} as Record<string, unknown>,
  started_at: `2030-01-0${String(repeat + 1)}T03:04:05.678901+00:00`,
  arm_version: arm === "alpha" ? "v1.0.0" : null,
  hook_events: (arm === "alpha" ? { "hook_response:SessionStart": 1 } : {}) as Record<string, number>,
  claude_init: {
    model: "made-up-model-1",
    claude_code_version: "9.9.9",
    mcp_servers: [] as unknown[],
  },
});

const runs = (arm: string, cost: number) =>
  TASKS.flatMap((task) => [0, 1, 2, 3].map((repeat) => recordFixture(arm, task, repeat, cost)));

const fixture = () => ({
  summary: {
    bootstrap: { resamples: 10_000, method: "tasks, then runs within task" },
    manifest: { model: "made-up-model-1", arms: ["baseline", "alpha", "other"], task_ids: TASKS },
    arms: {
      baseline: { runs: 20, solved: 20, cost_per_solved: 0.1, mean_cost_per_run: 0.1 },
      alpha: {
        runs: 20,
        solved: 19,
        cost_per_solved: 2.4 / 19,
        mean_cost_per_run: 0.12,
        vs_baseline: { point: 2.4 / 19 / 0.1 - 1, ci95: [0.12345, 0.45678] },
        vs_matched_control: { point: 0.3, ci95: [0.1, 0.5] },
      },
      other: { runs: 20, solved: 20, cost_per_solved: 0.1, mean_cost_per_run: 0.1 },
    },
  },
  records: [...runs("baseline", 0.1), ...runs("alpha", 0.12), ...runs("other", 0.1)],
  facts: {
    arm: "alpha",
    name: "alpha",
    repo: "Alpha-Owner/alpha",
    commit: "a".repeat(40),
    pluginNames: ["alpha"],
    testedVersion: "1.0.0",
    hook: "hook_response:SessionStart",
    condition: "only in tests",
    confirmedFrom: [`https://github.com/Alpha-Owner/alpha/blob/${"a".repeat(40)}/README.md`],
    notes: ["A note about alpha."],
  } satisfies ArmFacts,
});

type Fixture = ReturnType<typeof fixture>;

const convertWith = (edit: (input: Fixture) => void) => {
  const input = fixture();
  edit(input);
  return convertStudy(input);
};

const recordOf = ({ records }: Fixture, arm: string) => {
  const record = records.find((item) => item.arm === arm);
  if (record === undefined) throw new Error(`no ${arm}`);
  return record;
};

describe("convertStudy", () => {
  it("takes the numbers and the setup from the source, rounded", () => {
    const { plugins, evidence } = convertStudy(fixture());
    expect(plugins).toHaveLength(1);
    expect(plugins[0]).toMatchObject({ id: "alpha-owner--alpha", pluginNames: ["alpha"] });
    expect(evidence).toHaveLength(1);
    expect(evidence[0]).toMatchObject({
      pluginId: "alpha-owner--alpha",
      study: { sourceCommit: SOURCE_COMMIT, date: "2030-01-04", relationship: "independent" },
      subject: { commit: "a".repeat(40), version: "1.0.0" },
      setup: { agentVersion: "9.9.9", model: "made-up-model-1", effort: null },
      comparator: "none",
      sample: { tasks: 5, runsPlugin: 20, runsComparator: 20 },
      cost: { ratio: 1.263, ci95: [1.123, 1.457] },
    });
  });

  it("gives pass rates without an interval, because the study has none", () => {
    expect(convertStudy(fixture()).evidence[0]?.pass).toEqual({
      plugin: 0.95,
      comparator: 1,
      diffPp: -5,
      ciPp95: null,
    });
  });

  it("tells readers the plain cost and the study's preferred comparison", () => {
    const notes = convertStudy(fixture()).evidence[0]?.notes.join(" ");
    expect(notes).toContain("A note about alpha.");
    expect(notes).toContain("19 of 20 runs passed with the plugin and 20 of 20 without");
    expect(notes).toContain("the ratio is 1.2.");
    expect(notes).toContain("a ratio of 1.3, 95% interval 1.1 to 1.5");
  });
});

describe("convertStudy stops", () => {
  it.each<[string, (input: Fixture) => unknown, RegExp]>([
    ["the Claude Code version changed during the runs", (f) => (recordOf(f, "alpha").claude_init.claude_code_version = "9.9.8"), /one Claude Code version/],
    ["another plugin version ran", (f) => (recordOf(f, "alpha").arm_version = "v2.0.0"), /v1\.0\.0/],
    ["the plugin's hook didn't run", (f) => (recordOf(f, "alpha").hook_events = {}), /wasn't active/],
    ["the control had a hook", (f) => (recordOf(f, "baseline").hook_events = { x: 1 }), /baseline isn't empty/],
    ["the control had a tool", (f) => (recordOf(f, "baseline").arm_version = "v1"), /baseline isn't empty/],
    ["an MCP server was connected", (f) => recordOf(f, "alpha").claude_init.mcp_servers.push("x"), /MCP server/],
    ["another model ran", (f) => (recordOf(f, "alpha").claude_init.model = "other"), /made-up-model-1/],
    ["Claude Code called a second model", (f) => (recordOf(f, "baseline").usage_aux = { small: {} }), /second model/],
    ["a run is missing", (f) => f.records.splice(0, 1), /same number of runs/],
    ["a run is there twice", (f) => f.records.push(recordOf(f, "alpha")), /more than once/],
    ["the costs don't add up", (f) => (recordOf(f, "alpha").cost_usd.total = 9), /doesn't match/],
    ["the published difference doesn't add up", (f) => (f.summary.arms.alpha.vs_baseline.point = 0.2), /doesn't match/],
    ["plain cost says something else", (f) => (f.summary.arms.alpha.vs_baseline.ci95 = [0.21, 0.4]), /plain cost/],
    ["a fact has no source", (f) => (f.facts.confirmedFrom = []), /confirmedFrom/],
    ["a value is missing", (f) => Reflect.deleteProperty(f.summary.arms.alpha.vs_baseline, "ci95"), /ci95/],
    ["the arm is missing", (f) => Reflect.deleteProperty(f.summary.arms, "alpha"), /alpha/],
  ])("when %s", (_name, edit, message) => {
    expect(() => convertWith(edit)).toThrow(message);
  });
});

describe("importTokentrial", () => {
  it("downloads only pinned files and writes the same files twice", async () => {
    const { summary, records, facts } = fixture();
    const lines = records.map((record) => JSON.stringify(record)).join("\n") + "\n";
    const fetch: typeof globalThis.fetch = (input) => {
      const url = input instanceof Request ? input.url : input.toString();
      if (!url.includes(SOURCE_COMMIT)) return Promise.reject(new Error("not pinned"));
      return Promise.resolve(url.endsWith(".jsonl") ? new Response(lines) : Response.json(summary));
    };
    const dataDir = tempDir();
    const first = await importTokentrial({ dataDir, facts, fetch });
    expect(await importTokentrial({ dataDir, facts, fetch })).toEqual(first);
    expect(readdirSync(join(dataDir, "evidence", "alpha-owner--alpha"))).toEqual([
      "tokentrial-v0.3--made-up-model-1--none.json",
    ]);
  });
});

describe("the tokentrial files in data/", () => {
  const dataDir = fileURLToPath(new URL("../../data/", import.meta.url));
  const files = validateData(dataDir).evidence.filter(({ study }) => study.id === STUDY_ID);

  // Copied by hand from results/v0.3-sonnet/summary.json at the pinned commit.
  it("has caveman on Sonnet with the published numbers, and nothing else", () => {
    expect(files).toHaveLength(1);
    const [item] = files;
    if (item === undefined) throw new Error("no evidence");
    expect(item).toMatchObject({
      pluginId: "juliusbrussee--caveman",
      study: { date: "2026-11-13" },
      subject: { commit: "1e91f1306d602d4ca23618701b1185575ae1869b", version: "4.1.0" },
      setup: { agentVersion: "2.1.322", model: "claude-sonnet-5-5", effort: null },
      comparator: "none",
      condition: "with skills and slash commands switched off, the plugin's own included",
      sample: { tasks: 18, runsPlugin: 54, runsComparator: 54 },
      cost: { ratio: 1.225, ci95: [1.132, 1.322] },
      pass: { plugin: 0.963, comparator: 0.981, diffPp: -1.9, ciPp95: null },
    });
    expect(judgeEvidence(item).verdict).toBe("COSTS MORE");
  });
});
