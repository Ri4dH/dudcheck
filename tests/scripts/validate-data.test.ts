import { mkdirSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MAX_FILE_BYTES } from "../../scripts/lib/json-file.js";
import { formatProblem, validateData } from "../../scripts/lib/validate-data.js";
import { evidenceExample, pluginExample } from "../fixtures/examples.js";
import { EVIDENCE_FILE, PLUGIN_FILE, put, putValidData } from "./fixtures/data-dir.js";
import { tempDir } from "./fixtures/temp-dir.js";

/** The problems found after changing a valid data folder, one line each. */
function problemsAfter(change: (dataDir: string) => void): string[] {
  const dir = tempDir();
  putValidData(dir);
  change(dir);
  return validateData(dir).problems.map(formatProblem);
}

const putEvidence = (edit: (evidence: ReturnType<typeof evidenceExample>) => void) => (dir: string) => {
  const evidence = evidenceExample();
  edit(evidence);
  put(dir, EVIDENCE_FILE, evidence);
};

const secondPlugin = () => ({
  ...pluginExample(),
  id: "someone--other",
  repo: "someone/other",
  pluginNames: ["other"],
});

describe("validateData", () => {
  it("accepts valid data and returns it", () => {
    const dir = tempDir();
    putValidData(dir);
    const report = validateData(dir);
    expect(report.problems).toEqual([]);
    expect(report.plugins).toEqual([pluginExample()]);
    expect(report.evidence).toEqual([evidenceExample()]);
  });

  it("accepts a plugin without evidence", () => {
    expect(problemsAfter((dir) => { put(dir, "plugins/someone--other.json", secondPlugin()); })).toEqual([]);
  });

  it("ignores the .DS_Store files macOS adds", () => {
    expect(problemsAfter((dir) => { put(dir, "plugins/.DS_Store", "x"); })).toEqual([]);
  });

  it.each<[string, (dir: string) => void, string, RegExp]>([
    ["invalid JSON", (dir) => { put(dir, PLUGIN_FILE, "{"); }, PLUGIN_FILE, /isn't valid JSON/],
    ["invalid UTF-8", (dir) => { put(dir, EVIDENCE_FILE, Uint8Array.of(0xff)); }, EVIDENCE_FILE, /isn't valid UTF-8/],
    ["a huge file", (dir) => { put(dir, EVIDENCE_FILE, " ".repeat(MAX_FILE_BYTES + 1)); }, EVIDENCE_FILE, /too large/],
    ["a huge text file", (dir) => { put(dir, "LICENSE", " ".repeat(MAX_FILE_BYTES + 1)); }, "LICENSE", /too large/],
    ["an unknown key", (dir) => { put(dir, PLUGIN_FILE, { ...pluginExample(), stars: 1 }); }, PLUGIN_FILE, /"stars"/],
    ["a link that isn't https", (dir) => { put(dir, PLUGIN_FILE, { ...pluginExample(), homepage: "http://example.com" }); }, PLUGIN_FILE, /homepage: /],
    ["a run count of zero", putEvidence(({ sample }) => { sample.runsPlugin = 0; }), EVIDENCE_FILE, /sample\.runsPlugin: /],
    ["a fractional run count", putEvidence(({ sample }) => { sample.tasks = 1.5; }), EVIDENCE_FILE, /sample\.tasks: /],
    ["an interval in the wrong order", putEvidence(({ cost }) => { Object.assign(cost, { ratio: 1, ci95: [1.126, 0.809] }); }), EVIDENCE_FILE, /cost\.ci95: interval must be ordered/],
    ["an interval without the estimate", putEvidence(({ cost }) => { cost.ci95 = [1, 1.126]; }), EVIDENCE_FILE, /cost\.ci95: must contain ratio/],
    ["pass rates that disagree with the difference", putEvidence(({ pass }) => { pass.plugin = 0.8; }), EVIDENCE_FILE, /pass\.diffPp: must equal/],
    ["too many decimals in a ratio", putEvidence(({ cost }) => { cost.ratio = 0.9891; }), EVIDENCE_FILE, /cost\.ratio: has more than 3 decimals/],
    ["too many decimals in points", putEvidence(({ pass }) => { pass.ciPp95 = [0, 10.01]; }), EVIDENCE_FILE, /pass\.ciPp95\.1: has more than 1 decimal/],
    ["a stray file", (dir) => { put(dir, "notes.txt", "x"); }, "notes.txt", /unexpected file/],
    ["a stray file among plugins", (dir) => { put(dir, "plugins/a.txt", "x"); }, "plugins/a.txt", /unexpected file/],
    ["a stray file among evidence", (dir) => { put(dir, "evidence/a.json", {}); }, "evidence/a.json", /unexpected file/],
    ["a stray folder", (dir) => { mkdirSync(join(dir, "plugins", "sub")); }, "plugins/sub", /unexpected folder/],
    ["a missing folder", (dir) => { rmSync(join(dir, "evidence"), { recursive: true }); }, "evidence", /missing/],
  ])("reports %s, with the file and the reason", (_name, change, file, message) => {
    const problems = problemsAfter(change);
    expect(problems.join("\n")).toMatch(message);
    // One cause can break two rules, but only in the file that was changed.
    for (const problem of problems) expect(problem.startsWith(`data/${file}: `)).toBe(true);
  });

  it("reports a plugin file whose name isn't its id", () => {
    expect(problemsAfter((dir) => { put(dir, "plugins/other.json", secondPlugin()); })).toEqual([
      'data/plugins/other.json: must be named "someone--other.json", to match its id',
    ]);
  });

  it("reports an evidence file whose name isn't study--model--comparator", () => {
    const wrong = "evidence/dietrichgebert--ponytail/wrong.json";
    expect(
      problemsAfter((dir) => { put(dir, wrong, { ...evidenceExample(), comparator: "placebo" }); }),
    ).toEqual([
      `data/${wrong}: must be named "skill-placebo-v0.1.1--claude-opus-5-5--placebo.json", to match its study, model and comparator`,
    ]);
  });

  it("reports evidence in another plugin's folder", () => {
    const problems = problemsAfter((dir) => {
      put(dir, "plugins/someone--other.json", secondPlugin());
      put(dir, EVIDENCE_FILE.replace("dietrichgebert--ponytail", "someone--other"), evidenceExample());
    });
    expect(problems.join("\n")).toMatch(
      /^data\/evidence\/someone--other\/.*: is in the folder "someone--other", but its pluginId is "dietrichgebert--ponytail"$/m,
    );
  });

  it("reports the same study, model and comparator twice for one plugin", () => {
    const problems = problemsAfter((dir) => {
      put(dir, "evidence/dietrichgebert--ponytail/copy.json", evidenceExample());
    });
    expect(problems.join("\n")).toMatch(/same study, model and comparator as data\/evidence\//);
  });

  it("reports evidence for a plugin that isn't listed", () => {
    const problems = problemsAfter((dir) => { rmSync(join(dir, PLUGIN_FILE)); });
    expect(problems).toEqual([
      `data/${EVIDENCE_FILE}: its plugin has no file: data/${PLUGIN_FILE} doesn't exist`,
    ]);
  });

  it.each([
    ["plugin name in one repo", { pluginNames: ["x", "Ponytail"] }, /plugin name "ponytail" of dietrichgebert\/ponytail is also claimed by data\/plugins\/dietrichgebert--ponytail--two\.json/],
    ["content hash", { pluginNames: [], contentHashes: [`sha256:${"0".repeat(64)}`] }, /content hash "sha256:0{64}" is also claimed by data\/plugins\//],
  ])("reports two entries that claim the same %s", (_name, edit, message) => {
    const problems = problemsAfter((dir) => {
      put(dir, PLUGIN_FILE, { ...pluginExample(), contentHashes: [`sha256:${"0".repeat(64)}`] });
      const id = "dietrichgebert--ponytail--two";
      put(dir, `plugins/${id}.json`, { ...pluginExample(), ...edit, id });
    });
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(message);
  });

  it("reports a plugin that one entry tested and another says wasn't", () => {
    const problems = problemsAfter((dir) => {
      const notTested = {
        pluginNames: ["ponytail"],
        repos: ["someone/other", "dietrichgebert/ponytail"],
        reason: "Made up.",
      };
      put(dir, "plugins/someone--other.json", { ...secondPlugin(), notTested });
    });
    expect(problems.join("\n")).toMatch(/"ponytail" of dietrichgebert\/ponytail is also claimed/);
  });

  it("allows the same plugin name in different repos", () => {
    expect(
      problemsAfter((dir) => {
        put(dir, "plugins/someone--other.json", { ...secondPlugin(), pluginNames: ["ponytail"] });
      }),
    ).toEqual([]);
  });

  it("reports a linked folder, and doesn't read it", () => {
    const outside = tempDir();
    put(outside, "x.json", "{");
    const problems = problemsAfter((dir) => {
      // A junction needs no special rights on Windows. Elsewhere this is a normal symlink.
      symlinkSync(outside, join(dir, "evidence", "someone--other"), "junction");
    });
    expect(problems).toEqual([
      "data/evidence/someone--other: is a symbolic link, which isn't allowed",
    ]);
  });

  // Windows only lets administrators create file links.
  it.skipIf(process.platform === "win32")("reports a linked file", () => {
    const problems = problemsAfter((dir) => {
      rmSync(join(dir, "LICENSE"));
      symlinkSync(join(dir, PLUGIN_FILE), join(dir, "LICENSE"));
    });
    expect(problems).toEqual(["data/LICENSE: is a symbolic link, which isn't allowed"]);
  });

  it("reports every problem, not only the first", () => {
    const problems = problemsAfter((dir) => {
      put(dir, PLUGIN_FILE, { ...pluginExample(), name: "", homepage: "ftp://example.com" });
      put(dir, EVIDENCE_FILE, "{");
      put(dir, "stray", "x");
    });
    expect(problems).toHaveLength(4);
  });

  it("reports a data folder that doesn't exist", () => {
    expect(validateData(join(tempDir(), "none")).problems.map(formatProblem)).toEqual([
      "data: is missing or isn't a folder",
    ]);
  });
});

describe("formatProblem", () => {
  it("replaces control characters, so a file name can't write to the terminal", () => {
    expect(formatProblem({ file: "a\u001b[2J\n::error", message: "b\u009b" })).toBe(
      "data/a?[2J?::error: b?",
    );
  });
});

it("refuses a study of another agent, which would look like a verdict for Claude Code", () => {
  const dir = tempDir();
  putValidData(dir);
  const { setup } = evidenceExample();
  put(dir, EVIDENCE_FILE, { ...evidenceExample(), setup: { ...setup, agent: "other-agent" } });
  expect(validateData(dir).problems).toEqual([
    { file: EVIDENCE_FILE, message: 'setup.agent: must be "claude-code"; other agents are out of scope' },
  ]);
});
