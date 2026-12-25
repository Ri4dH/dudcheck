import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { INDEX_URL } from "../../src/evidence/index-store.js";
import type { EvidenceIndex } from "../../src/evidence/schemas.js";
import { fakeHome, skillFile } from "../discovery/helpers.js";
import {
  ADHD,
  CAVEMAN,
  evidenceOf,
  install,
  KARPATHY,
  PONYTAIL,
  realIndex,
  runCli,
  UNKNOWN,
} from "./helpers.js";

const OPUS = ["--model", "claude-opus-5-5"];
const CARD = "project/dudcheck-card.svg";

function everything() {
  const home = fakeHome();
  install(home, [UNKNOWN, KARPATHY, ADHD, PONYTAIL, CAVEMAN]);
  return home;
}

describe("scan", () => {
  it("prints the output in cli.md", async () => {
    const home = everything();
    home.write(".claude/settings.json", {
      model: "claude-opus-5-5",
      enabledPlugins: { "ponytail@ponytail": false, "caveman@caveman": true },
    });
    const { code, stdout, stderr, requests } = await runCli(home, []);
    expect(stdout).toBe(
      [
        "dudcheck: 5 plugins found, 3 with evidence for Claude Opus 5.5",
        "",
        "  COSTS MORE  caveman                 +14% cost, no proven gain in pass rate  30 runs",
        "  UNCLEAR     i-have-adhd             +2% cost, too few runs to tell          30 runs",
        "              always-on mode only",
        "  UNCLEAR     ponytail                -1% cost, too few runs to tell          30 runs  (disabled)",
        "  UNTESTED    andrej-karpathy-skills",
        "              The study tested the repo's CLAUDE.md, not the plugin.",
        "  UNTESTED    1 with no evidence yet (--all lists them)",
        "",
        "  Tested with: Claude Opus 5.5, on short standard tasks",
        "  Not the version or commit you have: caveman, i-have-adhd, ponytail",
        "  Details: dudcheck show caveman",
        "",
      ].join("\n"),
    );
    expect({ code, stderr, requests }).toEqual({ code: 0, stderr: "", requests: [INDEX_URL] });
    expect((await runCli(home, ["scan"])).requests).toEqual([]);
  });

  describe("plugins without evidence", () => {
    const skills = (home: ReturnType<typeof fakeHome>, names: string[]) => {
      for (const name of names) home.write(`.claude/skills/${name}/SKILL.md`, skillFile(name));
    };
    const LINE = "  UNTESTED    3 with no evidence yet (--all lists them)";

    it("share one line at the end, however many there are", async () => {
      const home = fakeHome();
      install(home, [UNKNOWN, CAVEMAN]);
      skills(home, ["made-up-a", "made-up-b"]);
      const lines = (await runCli(home, OPUS)).stdout.split("\n");
      expect(lines.filter((line) => line.includes("UNTESTED"))).toEqual([LINE]);
      expect(lines[0]).toBe("dudcheck: 4 plugins found, 1 with evidence for Claude Opus 5.5");
      expect(lines.join("\n")).not.toMatch(/my-plugin|made-up/);
    });

    it("stand alone when nothing else is installed", async () => {
      const home = fakeHome();
      skills(home, ["made-up-a", "made-up-b", "made-up-c"]);
      expect((await runCli(home, OPUS)).stdout).toBe(
        `dudcheck: 3 plugins found, 0 with evidence for Claude Opus 5.5\n\n${LINE}\n`,
      );
    });

    it("are all listed with --all", async () => {
      const home = fakeHome();
      install(home, [UNKNOWN]);
      home.write(".claude/settings.json", { enabledPlugins: { "my-plugin@my-plugin": false } });
      skills(home, ["made-up-a"]);
      const { stdout } = await runCli(home, [...OPUS, "--all"]);
      expect(stdout).toMatch(/UNTESTED {4}made-up-a +no evidence yet\n/);
      expect(stdout).toMatch(/UNTESTED {4}my-plugin +no evidence yet +\(disabled\)\n/);
      expect(stdout).not.toContain("--all");
    });

    it("keep their own row when there is a specific reason", async () => {
      const home = fakeHome();
      install(home, [KARPATHY, PONYTAIL, UNKNOWN]);
      skills(home, ["caveman"]);
      const index = realIndex();
      index.evidence = index.evidence.filter(
        ({ pluginId, comparator }) =>
          pluginId !== "dietrichgebert--ponytail" || comparator === "placebo",
      );
      const { stdout } = await runCli(home, OPUS, { index });
      expect(stdout).toMatch(/UNTESTED +andrej-karpathy-skills\n +The study tested/);
      expect(stdout).toMatch(/UNTESTED +caveman +might be/);
      expect(stdout).toMatch(/UNTESTED +ponytail +only compared with a placebo/);
      expect(stdout).toContain("1 with no evidence yet");
    });

    it("are always listed in --json", async () => {
      const home = fakeHome();
      skills(home, ["made-up-a", "made-up-b"]);
      const plain = (await runCli(home, ["--json"])).stdout;
      expect(JSON.parse(plain)).toMatchObject({
        plugins: [{ name: "made-up-a" }, { name: "made-up-b" }],
      });
      expect((await runCli(home, ["--json", "--all"])).stdout).toContain("made-up-b");
    });
  });

  it("works with nothing installed", async () => {
    const { code, stdout } = await runCli(fakeHome(), OPUS);
    expect(code).toBe(0);
    expect(stdout).toBe("dudcheck: 0 plugins found, 0 with evidence for Claude Opus 5.5\n");
  });

  it("never gives a verdict for a shared name", async () => {
    const home = fakeHome();
    home.write(".claude/skills/caveman/SKILL.md", skillFile("caveman"));
    const { stdout } = await runCli(home, OPUS);
    expect(stdout).toContain("1 plugin found, 0 with evidence");
    expect(stdout).toMatch(/UNTESTED +caveman +might be juliusbrussee\/caveman, only the name matches/);
    expect(stdout).not.toContain("COSTS MORE");
  });

  it("says when the version is the same and the commit unknown", async () => {
    const home = fakeHome();
    const { version, commit } = evidenceOf(realIndex(), "juliusbrussee--caveman").subject;
    install(home, [{ ...CAVEMAN, record: { version } }]);
    const { stdout } = await runCli(home, OPUS);
    expect(stdout).toContain("COSTS MORE");
    expect(stdout).toContain("Same version, commit unknown: caveman");
    install(home, [{ ...CAVEMAN, record: { version, gitCommitSha: commit } }]);
    expect((await runCli(home, OPUS)).stdout).not.toMatch(/commit/);
  });
});

describe("models", () => {
  const twoModels = () => {
    const index = realIndex();
    const extra = structuredClone(evidenceOf(index, "juliusbrussee--caveman"));
    extra.setup.model = "claude-haiku-5-5";
    extra.cost = { ratio: 0.8, ci95: [0.7, 0.9] };
    index.evidence.unshift(extra);
    return index;
  };
  const home = () => {
    const made = fakeHome();
    install(made, [CAVEMAN]);
    return made;
  };

  it("shows only the user's model if it has evidence", async () => {
    const { stdout } = await runCli(home(), OPUS, { index: twoModels() });
    expect(stdout).toContain("COSTS MORE");
    expect(stdout).not.toContain("HELPS");
  });

  it.each([
    ["no model", [], "Your model isn't known"],
    ["an alias", ["--model", "opus"], '"opus" can mean different models'],
    ["a model without evidence", ["--model", "claude-opus-9"], "0 with evidence for Claude Opus 9"],
  ])("%s: one row per model, each naming it", async (_, args, expected) => {
    const { stdout } = await runCli(home(), args, { index: twoModels() });
    expect(stdout).toContain(expected);
    expect(stdout).toMatch(/COSTS MORE +caveman .*Claude Opus 5\.5/);
    expect(stdout).toMatch(/HELPS +caveman .*Claude Haiku 5\.5/);
    if (args.length > 0) expect(stdout.indexOf("Opus 5.5")).toBeLessThan(stdout.indexOf("Haiku"));
  });

  it("lists results that disagree on one model", async () => {
    const index = twoModels();
    for (const item of index.evidence) item.setup.model = "claude-opus-5-5";
    const { stdout } = await runCli(home(), OPUS, { index });
    expect(stdout).toMatch(/CONFLICTING +caveman +clear results disagree: HELPS \(.+\); COSTS MORE \(/);
  });

  it("says when a study isn't independent, forced the plugin on or didn't measure passes", async () => {
    const index = realIndex();
    const item = evidenceOf(index, "juliusbrussee--caveman");
    item.study.relationship = "competitor";
    item.setup.activation = "forced";
    item.pass = null;
    const { stdout } = await runCli(home(), OPUS, { index });
    expect(stdout).toContain("+14% cost, pass rate not measured");
    expect(stdout).toContain("study by a competitor");
    expect(stdout).toContain("forced on for the test");
  });
});

it("shows the author's reply next to the verdict", async () => {
  const home = everything();
  const index = realIndex();
  const url = "https://example.com/reply";
  const entry = index.plugins.find(({ id }) => id === "juliusbrussee--caveman");
  if (entry) entry.authorReply = { text: "Made up.", url, date: "2027-01-01" };
  expect((await runCli(home, [...OPUS, "--share"], { index })).stdout).toContain(url);
  expect(readFileSync(home.path(CARD), "utf8")).toContain(url);
  expect((await runCli(home, [...OPUS, "--json"])).stdout).toContain(url);
});

it("says so when a plugin was only compared with a placebo", async () => {
  const home = everything();
  const index = realIndex();
  index.evidence = index.evidence.filter(({ comparator }) => comparator === "placebo");
  const text = "only compared with a placebo so far";
  expect((await runCli(home, OPUS, { index })).stdout).toMatch(`UNTESTED    caveman                 ${text}`);
  expect((await runCli(home, ["show", "caveman"])).stdout).toContain(text);
});

describe("opposite MIXED results", () => {
  const TEXT =
    "clear results disagree: MIXED, better but dearer (Study A); MIXED, worse but cheaper (Study B)";

  function opposite(): EvidenceIndex {
    const index = realIndex();
    const a = evidenceOf(index, "juliusbrussee--caveman");
    a.study.title = "Study A";
    a.cost = { ratio: 1.2, ci95: [1.1, 1.3] };
    a.pass = { plugin: 0.9, comparator: 0.8, diffPp: 10, ciPp95: [5, 15] };
    const b = structuredClone(a);
    b.study.title = "Study B";
    b.cost = { ratio: 0.8, ci95: [0.7, 0.9] };
    b.pass = { plugin: 0.7, comparator: 0.8, diffPp: -10, ciPp95: [-15, -5] };
    index.evidence.push(b);
    return index;
  }

  it("give each direction in scan, --json, --share and show", async () => {
    const home = fakeHome();
    install(home, [CAVEMAN]);
    const index = opposite();

    const { stdout } = await runCli(home, [...OPUS, "--share"], { index });
    expect(stdout).toMatch(/CONFLICTING +caveman /);
    expect(stdout).toContain(TEXT);

    const card = readFileSync(home.path(CARD), "utf8").replace(/<[^>]*>/g, " ");
    expect(card.replace(/\s+/g, " ")).toContain(TEXT);

    const json = JSON.parse((await runCli(home, [...OPUS, "--json"])).stdout) as unknown;
    const verdicts = [
      {
        verdict: "CONFLICTING",
        summary: TEXT,
        evidence: [
          { verdict: "MIXED", direction: "better but dearer", study: "Study A" },
          { verdict: "MIXED", direction: "worse but cheaper", study: "Study B" },
        ],
      },
    ];
    expect(json).toMatchObject({ plugins: [{ verdicts }] });
    const shownJson = await runCli(home, ["show", "caveman", "--json"]);
    expect(JSON.parse(shownJson.stdout)).toMatchObject({ verdicts });

    const shown = (await runCli(home, ["show", "caveman"])).stdout;
    expect(shown).toContain(`CONFLICTING  ${TEXT}`);
    expect(shown).toMatch(/Result +MIXED, better but dearer\n/);
    expect(shown).toMatch(/Result +MIXED, worse but cheaper\n/);
  });

  it("have no direction in --json when the verdict isn't MIXED", async () => {
    const home = fakeHome();
    install(home, [CAVEMAN]);
    const { stdout } = await runCli(home, [...OPUS, "--json"]);
    expect(JSON.parse(stdout)).toMatchObject({
      plugins: [{ verdicts: [{ evidence: [{ verdict: "COSTS MORE", direction: null }] }] }],
    });
  });
});

describe("--json", () => {
  it("prints only JSON, with every condition and source", async () => {
    const home = everything();
    home.write(".claude/plugins/known_marketplaces.json", "{broken");
    const broken = await runCli(home, [...OPUS, "--json"]);
    expect(broken.stderr).toBe("");
    expect(JSON.parse(broken.stdout)).toMatchObject({ warnings: [expect.any(String)] });

    install(home, [ADHD, PONYTAIL]);
    home.write(".claude/settings.json", { enabledPlugins: { "ponytail@ponytail": false } });
    const { stdout } = await runCli(home, [...OPUS, "--json"]);
    expect(JSON.parse(stdout)).toMatchObject({
      schemaVersion: 1,
      model: "claude-opus-5-5",
      found: 2,
      withEvidence: 2,
      plugins: [
        {
          name: "i-have-adhd",
          pluginId: "ayghri--i-have-adhd",
          disabled: false,
          verdicts: [
            {
              verdict: "UNCLEAR",
              conditions: ["always-on mode only"],
              runs: 30,
              evidence: [
                {
                  url: "https://github.com/simonether/skill-placebo",
                  date: "2026-09-30",
                  testedVersion: "0.3.0",
                  installedVersion: "different",
                },
              ],
            },
          ],
        },
        { name: "ponytail", disabled: true },
      ],
    });
  });

  it("gives null, not false, when the settings can't be read", async () => {
    const home = everything();
    home.write(".claude/settings.json", "{");
    const { stdout } = await runCli(home, ["--json"]);
    const { plugins } = JSON.parse(stdout) as { plugins: { disabled: unknown }[] };
    expect(new Set(plugins.map(({ disabled }) => disabled))).toEqual(new Set([null]));
  });
});

describe("--share", () => {
  it("shows only plugins with evidence, with their conditions", async () => {
    const home = everything();
    home.write(".claude/settings.json", { enabledPlugins: { "ponytail@ponytail": false } });
    const { code, stdout } = await runCli(home, [...OPUS, "--share"]);
    expect(code).toBe(0);
    expect(stdout).toContain("dudcheck-card.svg");
    const card = readFileSync(home.path(CARD), "utf8");
    for (const text of ["caveman", "ponytail", "always-on mode only", "Claude Opus 5.5", "30 runs"]) {
      expect(card).toContain(text);
    }
    expect(card).toContain('href="https://github.com/simonether/skill-placebo"');
    for (const text of ["my-plugin", "karpathy", "disabled", "5 plugins"]) {
      expect(card).not.toContain(text);
    }
  });

  it("escapes text from the index", async () => {
    const home = everything();
    const index = realIndex();
    evidenceOf(index, "ayghri--i-have-adhd").condition = `<script>"&'`;
    await runCli(home, [...OPUS, "--share"], { index });
    const card = readFileSync(home.path(CARD), "utf8");
    expect(card).toContain("&lt;script&gt;&quot;&amp;&#39;");
    expect(card).not.toContain("<script");
  });

  it("never cuts off a condition or a side of a disagreement", async () => {
    const home = everything();
    const index = realIndex();
    const condition = `${"only with the optional mode ".repeat(3)}and the end`;
    evidenceOf(index, "ayghri--i-have-adhd").condition = condition;
    const caveman = evidenceOf(index, "juliusbrussee--caveman");
    caveman.study.title = "A long title ".repeat(12).trim();
    const other = structuredClone(caveman);
    other.cost = { ratio: 0.8, ci95: [0.7, 0.9] };
    index.evidence.push(other);
    await runCli(home, [...OPUS, "--share"], { index });
    const words = readFileSync(home.path(CARD), "utf8").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
    expect(words).toContain(condition);
    expect(words).toContain("COSTS MORE (A long");
    expect(words).toContain("HELPS (A long");
  });

  it("doesn't replace a file", async () => {
    const home = everything();
    writeFileSync(home.path(CARD), "mine");
    const { code, stderr } = await runCli(home, [...OPUS, "--share"]);
    expect(code).toBe(2);
    expect(stderr).toContain("already exists");
    expect(readFileSync(home.path(CARD), "utf8")).toBe("mine");
  });

  it("writes nothing without evidence", async () => {
    const home = fakeHome();
    const { stderr } = await runCli(home, ["--share"]);
    expect(stderr).toContain("no card");
    expect(existsSync(home.path(CARD))).toBe(false);
  });
});

describe("colour", () => {
  const colours = async (options: { isTerminal: boolean; env?: Record<string, string> }) =>
    (await runCli(everything(), OPUS, options)).stdout.includes("\u001b[");
  it("is only for terminals, and respects NO_COLOR", async () => {
    expect(await colours({ isTerminal: true })).toBe(true);
    expect(await colours({ isTerminal: false })).toBe(false);
    expect(await colours({ isTerminal: true, env: { NO_COLOR: "1" } })).toBe(false);
    expect(await colours({ isTerminal: true, env: { TERM: "dumb" } })).toBe(false);
  });
});
