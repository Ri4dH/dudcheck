import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { importJetbrains } from "../../scripts/jetbrains/import.js";
import { convertPonytail } from "../../scripts/jetbrains/convert.js";
import { PONYTAIL } from "../../scripts/jetbrains/source.js";
import { judgeEvidence } from "../../src/verdict/verdict.js";
import { tempDir } from "./fixtures/temp-dir.js";

const { plugin, evidence } = convertPonytail(PONYTAIL);

describe("the JetBrains ponytail study", () => {
  it("turns the published median change in cost into a ratio, without an interval", () => {
    expect(evidence.cost).toEqual({ ratio: 0.897, ci95: null });
    expect(evidence.sample).toEqual({ tasks: 80, runsPlugin: 80, runsComparator: 80 });
    expect(evidence.comparator).toBe("none");
  });

  it("doesn't pass off the mean score, which has partial credit, as a pass rate", () => {
    expect(evidence.pass).toBeNull();
    expect(evidence.notes.join(" ")).toContain("0.334 with the ruleset and 0.378 without");
  });

  it("gives no verdict without an interval", () => {
    expect(judgeEvidence(evidence)).toEqual({ verdict: "UNCLEAR", rule: 2, passMeasured: false });
  });

  it("can't match an installed plugin or skill, because the plugin itself wasn't installed", () => {
    expect(plugin.id).toBe("dietrichgebert--ponytail--injected-ruleset");
    expect(plugin.pluginNames).toEqual([]);
    expect(plugin.contentHashes).toEqual([]);
    // The same name would make "dudcheck show ponytail" ambiguous.
    expect(plugin.name.toLowerCase()).not.toBe("ponytail");
    expect(evidence.setup.activation).toBe("forced");
  });

  it("records an archived copy, because a blog post has no commit", () => {
    expect(evidence.study).toMatchObject({
      sourceFile: null,
      sourceCommit: null,
      license: null,
      retrievedAt: "2026-12-24",
    });
    expect(evidence.study.archiveUrl).toBe(
      `https://web.archive.org/web/20261214111507/${evidence.study.url}`,
    );
  });

  it.each([
    ["-10.3", PONYTAIL.costChangePercent.quote, PONYTAIL.costChangePercent.value],
    ["80", PONYTAIL.pairs.quote, PONYTAIL.pairs.value],
    ["80", PONYTAIL.runsPlugin.quote, PONYTAIL.runsPlugin.value],
    ["2.1.201", PONYTAIL.agentVersion.quote, PONYTAIL.agentVersion.value],
    ["claude-sonnet-5", PONYTAIL.model.quote, PONYTAIL.model.value],
    ["medium", PONYTAIL.effort.quote, PONYTAIL.effort.value],
    ["4.8.4", PONYTAIL.version.quote, PONYTAIL.version.value],
  ])("quotes the post for %s", (text, quote, value) => {
    expect(String(value)).toBe(text);
    expect(quote).toContain(text.replace("-10.3", "10.3% less"));
  });

  it("expands the short commit in the post, and doesn't replace it", () => {
    const { value, short, quote } = PONYTAIL.commit;
    expect(quote).toContain(short);
    expect(value.startsWith(short)).toBe(true);
    expect(evidence.subject.commit).toBe(value);
  });

  it("stops if the commit doesn't start with the published one", () => {
    const commit = { ...PONYTAIL.commit, value: "a".repeat(40) };
    expect(() => convertPonytail({ ...PONYTAIL, commit })).toThrow("16f2980");
  });
});

it("writes one plugin entry and one evidence file, the same every time", () => {
  const dir = tempDir();
  const files = () =>
    readdirSync(dir, { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".json"))
      .sort()
      .map((file) => [file, readFileSync(join(dir, file), "utf8")]);
  importJetbrains(dir);
  const first = files();
  expect(first.map(([file]) => file)).toEqual([
    join(
      "evidence",
      "dietrichgebert--ponytail--injected-ruleset",
      "jetbrains-ponytail--claude-sonnet-5--none.json",
    ),
    join("plugins", "dietrichgebert--ponytail--injected-ruleset.json"),
  ]);
  importJetbrains(dir);
  expect(files()).toEqual(first);
});
