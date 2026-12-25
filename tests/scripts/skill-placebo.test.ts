import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { convertStudy } from "../../scripts/skill-placebo/convert.js";
import { importSkillPlacebo } from "../../scripts/skill-placebo/import.js";
import { SOURCE_COMMIT } from "../../scripts/skill-placebo/source.js";
import { factsFixture, lockFixture, resultsFixture } from "./fixtures/skill-placebo-source.js";
import { tempDir } from "./fixtures/temp-dir.js";

type Results = ReturnType<typeof resultsFixture>;

const convert = (results: unknown = resultsFixture()) =>
  convertStudy({ results, lock: lockFixture(), facts: factsFixture() });

/** Converts a copy of the fixture after changing alpha's comparison with no skill. */
const convertWith = (edit: (alpha: Results["vs_baseline"]["alpha"], results: Results) => void) => {
  const results = resultsFixture();
  edit(results.vs_baseline.alpha, results);
  return convert(results);
};

describe("convertStudy", () => {
  it("makes one plugin and two evidence entries per skill, in a fixed order", () => {
    const { plugins, evidence } = convert();
    expect(plugins.map(({ id }) => id)).toEqual(["alpha-owner--alpha", "some-owner--beta.repo"]);
    expect(evidence.map(({ pluginId, comparator }) => [pluginId, comparator])).toEqual([
      ["alpha-owner--alpha", "none"],
      ["alpha-owner--alpha", "placebo"],
      ["some-owner--beta.repo", "none"],
      ["some-owner--beta.repo", "placebo"],
    ]);
  });

  it("takes plugin entries from the lock file and the confirmed facts", () => {
    expect(convert().plugins[1]).toEqual({
      schemaVersion: 1,
      id: "some-owner--beta.repo",
      name: "beta",
      repo: "some-owner/beta.repo",
      pluginNames: [],
      contentHashes: [],
      homepage: "https://github.com/Some-Owner/Beta.Repo",
      authorReply: null,
    });
  });

  it("rounds the comparison with no skill", () => {
    const [none] = convert().evidence;
    expect(none).toMatchObject({
      schemaVersion: 1,
      study: { sourceCommit: SOURCE_COMMIT, date: "2030-01-02", relationship: "independent" },
      subject: { commit: "a".repeat(40), version: "1.0.0" },
      setup: {
        agent: "claude-code",
        agentVersion: "9.9.9",
        model: "made-up-model-1",
        effort: "medium",
        activation: "installed-as-documented",
      },
      comparator: "none",
      sample: { tasks: 12, runsPlugin: 24, runsComparator: 25 },
      cost: { ratio: 1.235, ci95: [1.111, 1.457] },
      pass: { plugin: 0.833, comparator: 0.867, diffPp: -3.3, ciPp95: [-10, 10] },
    });
    expect(none?.notes).toContain("A note about alpha.");
  });

  it("takes the placebo comparison from its own numbers and quotes the study's verdict", () => {
    const [, placebo] = convert().evidence;
    expect(placebo).toMatchObject({
      comparator: "placebo",
      sample: { tasks: 12, runsPlugin: 24, runsComparator: 26 },
      cost: { ratio: 0.765, ci95: [0.654, 0.877] },
      pass: { plugin: 0.833, comparator: 0.767, diffPp: 6.7, ciPp95: [1.2, 13.3] },
    });
    expect(placebo?.notes.join(" ")).toContain('"no better than placebo"');
  });

  it("adds a condition or a plugin that wasn't tested only when the facts have one", () => {
    const facts = factsFixture();
    const reason = "Something else was tested.";
    Object.assign(facts["alpha"] ?? {}, { condition: "made-up mode only" });
    Object.assign(facts["beta"] ?? {}, {
      notTested: { pluginNames: ["beta"], repos: ["some-owner/beta.repo"], reason },
    });
    const { plugins, evidence } = convertStudy({
      results: resultsFixture(),
      lock: lockFixture(),
      facts,
    });
    expect(evidence.map(({ condition }) => condition)).toEqual([
      "made-up mode only",
      "made-up mode only",
      undefined,
      undefined,
    ]);
    expect(plugins.map(({ notTested }) => notTested?.reason)).toEqual([undefined, reason]);
    expect(Object.keys(plugins[0] ?? {})).not.toContain("notTested");
  });

  it("never writes -0", () => {
    const { evidence } = convertWith(({ pass_vs_baseline: pass }) => {
      Object.assign(pass, { pass_arm: 0.8666666666666667, diff_pp: -0, diff_ci_pp: [-10, -0] });
    });
    expect(Object.is(evidence[0]?.pass?.diffPp, 0)).toBe(true);
    expect(Object.is(evidence[0]?.pass?.ciPp95?.[1], 0)).toBe(true);
  });
});

describe("convertStudy stops", () => {
  it("when rounding would change the verdict", () => {
    expect(() =>
      convertWith(({ cost_vs_baseline: cost }) => {
        cost.ratio_ci = [1.0004, 1.4];
      }),
    ).toThrow(/alpha against none: rounding would change the verdict from COSTS MORE to UNCLEAR/);
  });

  it.each([
    ["onto", 1.1004, "1.1"],
    ["across", 1.09996, "1.1"],
  ])("when rounding would move an interval end %s a boundary", (_name, high, rounded) => {
    expect(() =>
      convertWith(({ cost_vs_baseline: cost }) => {
        Object.assign(cost, { ratio: 1, ratio_ci: [0.95, high] });
      }),
    ).toThrow(`alpha against none: rounding cost ${String(high)} to ${rounded}`);
  });

  it("when that happens against placebo, where our rules give no verdict", () => {
    expect(() =>
      convertWith((_alpha, { comparisons }) => {
        comparisons.alpha.diff_ci_pp = [0.04, 13.3];
      }),
    ).toThrow("alpha against placebo: rounding pass 0.04 to 0 ");
  });

  it("when the source doesn't have the expected shape, naming the field", () => {
    const results = resultsFixture();
    Object.assign(results.vs_baseline.alpha.cost_vs_baseline, { ratio: "1.2" });
    expect(() => convert(results)).toThrow(/results.*vs_baseline\.alpha\.cost_vs_baseline\.ratio/s);
  });

  it("when a value is missing instead of making one up", () => {
    const results = resultsFixture();
    Reflect.deleteProperty(results.comparisons.beta, "ratio_ci");
    expect(() => convert(results)).toThrow(/comparisons\.beta\.ratio_ci/);
  });

  it("when the source's own numbers disagree", () => {
    expect(() =>
      convertWith(({ pass_vs_baseline: pass }) => {
        pass.pass_arm = 0.5;
      }),
    ).toThrow(/alpha against none.*pass\.diffPp/s);
  });

  it("when the source, the lock file and the facts don't cover the same skills", () => {
    const facts = factsFixture();
    delete facts.beta;
    const input = { results: resultsFixture(), lock: lockFixture() };
    expect(() => convertStudy({ ...input, facts })).toThrow(/same skills.*beta/s);
  });

  it("when the facts were confirmed at another commit", () => {
    const lock = lockFixture();
    for (const skill of lock.skills) skill.sha = "c".repeat(40);
    expect(() =>
      convertStudy({ results: resultsFixture(), lock, facts: factsFixture() }),
    ).toThrow(/beta: .*confirmed at b{40}, but c{40} was tested/);
  });

  it("when a fact has no source at the tested commit", () => {
    const facts = factsFixture();
    if (facts.alpha) facts.alpha.confirmedFrom = ["https://github.com/alpha-owner/alpha"];
    expect(() =>
      convertStudy({ results: resultsFixture(), lock: lockFixture(), facts }),
    ).toThrow(/alpha: confirmedFrom/);
  });
});

describe("importSkillPlacebo", () => {
  const fakeFetch: typeof globalThis.fetch = (input) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (!url.includes(SOURCE_COMMIT)) return Promise.reject(new Error("not pinned"));
    return Promise.resolve(
      Response.json(url.endsWith("skills.lock.json") ? lockFixture() : resultsFixture()),
    );
  };
  const run = (dataDir: string) =>
    importSkillPlacebo({ dataDir, facts: factsFixture(), fetch: fakeFetch });

  const read = (dir: string) =>
    readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name))
      .sort()
      .map((file) => [file.slice(dir.length + 1).replaceAll("\\", "/"), readFileSync(file, "utf8")]);

  it("writes the same bytes every time, with matching names", async () => {
    const [first, second] = [tempDir(), tempDir()];
    await run(first);
    await run(second);
    await run(second);

    const files = read(first);
    expect(read(second)).toEqual(files);
    expect(files.map(([name]) => name)).toEqual([
      "evidence/alpha-owner--alpha/skill-placebo-v0.1.1--made-up-model-1--none.json",
      "evidence/alpha-owner--alpha/skill-placebo-v0.1.1--made-up-model-1--placebo.json",
      "evidence/some-owner--beta.repo/skill-placebo-v0.1.1--made-up-model-1--none.json",
      "evidence/some-owner--beta.repo/skill-placebo-v0.1.1--made-up-model-1--placebo.json",
      "plugins/alpha-owner--alpha.json",
      "plugins/some-owner--beta.repo.json",
    ]);
    for (const [, text] of files) expect(text).toMatch(/^\{\n {2}"schemaVersion": 1,\n[^\r]*\n\}\n$/);
  });

  it("keeps an author's reply, which doesn't come from this source", async () => {
    const dir = tempDir();
    await run(dir);
    const file = join(dir, "plugins", "alpha-owner--alpha.json");
    const authorReply = { text: "Hello", url: "https://example.com/1", date: "2030-02-03" };
    const entry = JSON.parse(readFileSync(file, "utf8")) as object;
    writeFileSync(file, JSON.stringify({ ...entry, authorReply }));

    await run(dir);
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({ ...entry, authorReply });
  });

  it("writes nothing when the source can't be used", async () => {
    const dir = tempDir();
    const fetch = () => Promise.resolve(new Response("{}"));
    await expect(importSkillPlacebo({ dataDir: dir, facts: factsFixture(), fetch })).rejects.toThrow();
    expect(readdirSync(dir)).toEqual([]);
  });
});
