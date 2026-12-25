import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { validateData } from "../../scripts/lib/validate-data.js";
import { convertStudy } from "../../scripts/prompt-compresor/convert.js";
import { importPromptCompresor } from "../../scripts/prompt-compresor/import.js";
import { PLUGIN_FACTS, type PluginFacts } from "../../scripts/prompt-compresor/plugin-facts.js";
import { parseCsv, SOURCE_COMMIT, STUDY_ID } from "../../scripts/prompt-compresor/source.js";
import { judgeEvidence } from "../../src/verdict/verdict.js";
import { tempDir } from "./fixtures/temp-dir.js";

// Everything in the fixtures is made up.
const runFixture = (config: string, task: string, repetition: number, cost: number) => ({
  run_id: `${config}-${task}-${String(repetition)}`,
  config,
  task,
  repetition,
  status: "ok",
  model: "made-up-model-1",
  init_model: "made-up-model-1",
  effort: "low",
  cc_version: "9.9.9 (Claude Code)",
  tool_version: config === "baseline" ? "-" : "a".repeat(40),
  activation_verified: true,
  activation_note: config === "baseline" ? "plugins=[] mcp=[]" : "active",
  cost_usd: cost,
  hidden_tests_pass: true,
  reverify_hidden_tests_pass: undefined as boolean | undefined,
  finished_at: `2030-01-0${String(repetition)}T03:04:05+00:00`,
});

const TASKS = ["one", "two"];
/** The medians are 2 and 3, so every task costs 50% more with the plugin. */
const arm = (config: string, costs: number[]) =>
  TASKS.flatMap((task) => costs.map((cost, i) => runFixture(config, task, i + 1, cost)));

const summaryFixture = (config: string, billed: number, cold: number) => ({
  config,
  runs: "6",
  invalid: "0",
  cost_change_pct: String(billed),
  cost_cold_change_pct: String(cold),
  success_rate: "1.0",
});

const fixture = () => ({
  summary: [
    summaryFixture("baseline", 0, 0),
    summaryFixture("alpha", 50, 12.34567),
    summaryFixture("not-a-plugin", 1, 1),
  ],
  runs: [...arm("baseline", [1, 2, 9]), ...arm("alpha", [3, 1, 4])],
  facts: {
    alpha: {
      name: "alpha",
      repo: "Alpha-Owner/alpha",
      commit: "a".repeat(40),
      pluginNames: ["alpha"],
      version: "1.0.0",
      confirmedFrom: [`https://github.com/Alpha-Owner/alpha/blob/${"a".repeat(40)}/README.md`],
      notes: ["A note about alpha."],
    },
  } satisfies Record<string, PluginFacts>,
});

type Fixture = ReturnType<typeof fixture>;
type Row = Record<string, unknown>;

/** `baseline` and `alpha` are the first run of each arm. */
const convertWith = (edit: (input: Fixture, baseline: Row, alpha: Row, summary: Row) => void) => {
  const input = fixture();
  const [baseline, alpha, summary] = [input.runs[0], input.runs[6], input.summary[1]];
  if (!baseline || !alpha || !summary) throw new Error("the fixture is incomplete");
  edit(input, baseline, alpha, summary);
  return convertStudy(input);
};

describe("convertStudy", () => {
  it("takes the numbers and the setup from the source, rounded", () => {
    const { plugins, evidence } = convertStudy(fixture());
    expect(plugins).toMatchObject([{ id: "alpha-owner--alpha", pluginNames: ["alpha"] }]);
    expect(evidence).toMatchObject([
      {
        pluginId: "alpha-owner--alpha",
        study: {
          sourceCommit: SOURCE_COMMIT,
          license: null,
          date: "2030-01-03",
          relationship: "independent",
        },
        subject: { commit: "a".repeat(40), version: "1.0.0" },
        setup: { agentVersion: "9.9.9", model: "made-up-model-1", effort: "low" },
        comparator: "none",
        sample: { tasks: 2, runsPlugin: 6, runsComparator: 6 },
        cost: { ratio: 1.123, ci95: null },
        pass: { plugin: 1, comparator: 1, diffPp: 0, ciPp95: null },
      },
    ]);
  });

  it("notes the other cost figure the study published", () => {
    const notes = convertStudy(fixture()).evidence[0]?.notes ?? [];
    expect(notes).toContain("A note about alpha.");
    expect(notes.join(" ")).toContain("the difference is +50.0%");
  });

  it("uses the study's second check of the tests where there is one", () => {
    const { evidence } = convertWith((_input, _baseline, alpha) => {
      Object.assign(alpha, { hidden_tests_pass: false, reverify_hidden_tests_pass: true });
    });
    expect(evidence[0]?.pass?.plugin).toBe(1);
  });
});

describe("convertStudy stops", () => {
  it.each<[string, Parameters<typeof convertWith>[0], RegExp]>([
    ["the baseline had a plugin", (_, b) => (b["activation_note"] = "plugins=['x'] mcp=[]"), /something installed/],
    ["another commit was tested", (_, _b, a) => (a["tool_version"] = "c".repeat(40)), /alpha: .*commit/],
    ["the plugin wasn't active", (_, _b, a) => (a["activation_verified"] = false), /alpha: .*active/],
    ["a run didn't finish normally", (_, _b, a) => (a["status"] = "timeout"), /status/],
    ["the setup differs between runs", (_, _b, a) => (a["effort"] = "high"), /same setup/],
    ["another model answered", (_, _b, a) => (a["init_model"] = "other"), /same setup/],
    ["an arm lacks a run", ({ runs }) => runs.pop(), /alpha: .*runs/],
    ["a run counts twice", (_, _b, a) => (a["repetition"] = 2), /alpha: .*runs/],
    ["the pass rate doesn't match the runs", (_, _b, a) => (a["hidden_tests_pass"] = false), /pass rate/],
    ["the cost doesn't match the runs", (_, _b, _a, s) => (s["cost_change_pct"] = "40"), /billed cost/],
    ["a plugin is missing", ({ summary }) => summary.splice(1, 1), /alpha: must be exactly once/],
    ["a number is missing", (_, _b, _a, s) => (s["cost_cold_change_pct"] = ""), /cost_cold_change_pct/],
    ["a fact has no source", ({ facts }) => (facts.alpha.confirmedFrom = []), /alpha: confirmedFrom/],
  ])("when %s", (_name, edit, message) => {
    expect(() => convertWith(edit)).toThrow(message);
  });
});

describe("parseCsv", () => {
  it("gives one object per row", () => {
    expect(parseCsv("a,b\r\n1,2\n3,\n")).toEqual([
      { a: "1", b: "2" },
      { a: "3", b: "" },
    ]);
  });

  it.each([
    ["quotes, which this file doesn't use", 'a,b\n"1,2",3\n'],
    ["a row of another length", "a,b\n1\n"],
    ["the same column twice", "a,a\n1,2\n"],
  ])("refuses %s", (_name, text) => {
    expect(() => parseCsv(text)).toThrow();
  });
});

describe("importPromptCompresor", () => {
  it("downloads only pinned files and writes the same files every time", async () => {
    const { summary, runs, facts } = fixture();
    const columns = Object.keys(summary[0] ?? {});
    const csv = [columns, ...summary.map((row) => Object.values(row))].map((r) => r.join(",")).join("\n");
    const jsonl = runs.map((run) => `${JSON.stringify(run)}\n`).join("");
    const fetch: typeof globalThis.fetch = (input) => {
      const url = input instanceof Request ? input.url : input.toString();
      if (!url.includes(SOURCE_COMMIT)) return Promise.reject(new Error("not pinned"));
      return Promise.resolve(new Response(url.endsWith(".csv") ? csv : jsonl));
    };
    const dataDir = tempDir();
    const file = join(dataDir, "evidence", "alpha-owner--alpha", `${STUDY_ID}--made-up-model-1--none.json`);
    await importPromptCompresor({ dataDir, facts, fetch });
    const first = readFileSync(file, "utf8");
    await importPromptCompresor({ dataDir, facts, fetch });
    expect(readFileSync(file, "utf8")).toBe(first);
    expect(readdirSync(join(dataDir, "plugins"))).toEqual(["alpha-owner--alpha.json"]);
  });
});

describe("the prompt-compresor files in data/", () => {
  const dataDir = fileURLToPath(new URL("../../data/", import.meta.url));
  const files = validateData(dataDir).evidence.filter(({ study }) => study.id === STUDY_ID);

  // Copied by hand from analysis/out/summary.csv at the pinned commit.
  it.each([
    ["mksglu--context-mode", 0.985, "+38.2%"],
    ["dietrichgebert--ponytail", 0.801, "-29.3%"],
    ["juliusbrussee--caveman", 1.047, "+3.2%"],
  ])("has %s with the published numbers, and no verdict from four tasks", (id, ratio, billed) => {
    const item = files.find(({ pluginId }) => pluginId === id);
    if (item === undefined) throw new Error(`no evidence for ${id}`);
    expect(item).toMatchObject({
      study: { date: "2026-10-20", license: null },
      setup: { agentVersion: "2.1.303", model: "claude-sonnet-5-5", effort: "medium" },
      comparator: "none",
      sample: { tasks: 4, runsPlugin: 12, runsComparator: 12 },
      cost: { ratio, ci95: null },
      pass: { plugin: 1, comparator: 1, diffPp: 0, ciPp95: null },
    });
    expect(item.notes.join(" ")).toContain(billed);
    expect(judgeEvidence(item)).toMatchObject({ verdict: "UNCLEAR", rule: 2 });
  });

  it("has every plugin the study tested, and nothing else", () => {
    expect(files).toHaveLength(Object.keys(PLUGIN_FACTS).length);
  });
});
