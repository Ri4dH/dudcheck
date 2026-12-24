import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { validateData } from "../../scripts/lib/validate-data.js";
import { discoverPlugins } from "../../src/discovery/discover.js";
import type { DiscoveredPlugin } from "../../src/discovery/types.js";
import { compareVersion, evidenceFor, matchPlugin } from "../../src/identity/match.js";
import { judgePlugin } from "../../src/verdict/combine.js";
import { fakeHome, skillFile, type FakeHome } from "../discovery/helpers.js";

/** Made-up installations, run through discovery and matching against the real data/ files. */
const data = validateData(fileURLToPath(new URL("../../data", import.meta.url)));
const MODEL = "claude-opus-5-5";

interface Install {
  name: string;
  marketplace: string;
  /** The marketplace's own repo */
  repo: string;
  /** `source` in the marketplace's list. Default: the marketplace's own repo */
  source?: unknown;
  record?: object;
}

function install(home: FakeHome, installs: Install[]): void {
  const plugins: Record<string, unknown> = {};
  const known: Record<string, unknown> = {};
  for (const { name, marketplace, repo, source = "./", record } of installs) {
    const installLocation = home.path(".claude", "plugins", "marketplaces", marketplace);
    plugins[`${name}@${marketplace}`] = [{ scope: "user", version: "0.0.1", ...record }];
    known[marketplace] = { source: { source: "github", repo }, installLocation };
    home.write(`.claude/plugins/marketplaces/${marketplace}/.claude-plugin/marketplace.json`, {
      name: marketplace,
      plugins: [{ name, source }],
    });
  }
  home.write(".claude/plugins/installed_plugins.json", { version: 2, plugins });
  home.write(".claude/plugins/known_marketplaces.json", known);
}

function look(plugin: DiscoveredPlugin | undefined) {
  if (plugin === undefined) throw new Error("the plugin wasn't found");
  const match = matchPlugin(plugin, data.plugins);
  const evidence = evidenceFor(match, data.evidence);
  return { match, evidence, verdicts: judgePlugin(evidence, MODEL).map(({ verdict }) => verdict) };
}

async function discoverOne(home: FakeHome) {
  const { plugins, warnings } = await discoverPlugins(home.ctx);
  expect(warnings).toEqual([]);
  expect(plugins).toHaveLength(1);
  return plugins[0];
}

const matchable = data.plugins.flatMap(({ id, homepage, pluginNames }) =>
  pluginNames.map((name) => ({ id, name, repo: homepage.replace("https://github.com/", "") })),
);

it("uses valid data", () => {
  expect(data.problems).toEqual([]);
  expect(matchable.length).toBeGreaterThan(0);
});

describe("installed from its own repo", () => {
  it.each(matchable)("$name matches $id and gets its verdict", async ({ id, name, repo }) => {
    const home = fakeHome();
    install(home, [{ name, marketplace: "made-up-market", repo }]);
    const { match, evidence, verdicts } = look(await discoverOne(home));

    expect(match).toEqual({ kind: "exact", pluginId: id });
    expect(evidence.map(({ comparator }) => comparator).sort()).toEqual(["none", "placebo"]);
    expect(verdicts).toHaveLength(1);
    expect(verdicts).not.toContain("UNTESTED");
  });
});

describe("sharing only a name", () => {
  const untested = { evidence: [], verdicts: ["UNTESTED"] };

  it.each(matchable)("$name from another repo gets no verdict", async ({ id, name }) => {
    const home = fakeHome();
    install(home, [{ name, marketplace: name, repo: "made-up-owner/copy" }]);
    expect(look(await discoverOne(home))).toEqual({
      match: { kind: "possible", pluginIds: [id] },
      ...untested,
    });
  });

  it.each(data.plugins)("a skill called $name gets no verdict", async ({ id, name }) => {
    const home = fakeHome();
    home.write(`.claude/skills/${name}/SKILL.md`, skillFile(name));
    expect(look(await discoverOne(home))).toEqual({
      match: { kind: "possible", pluginIds: [id] },
      ...untested,
    });
  });
});

describe("a marketplace that lists plugins from other repos", () => {
  it("matches on the plugin's own repo", async () => {
    const home = fakeHome();
    // The shape Claude Code 2.1.346 records for a plugin from the official marketplace.
    const sha = "a".repeat(40);
    const source = { source: "url", url: "https://github.com/JuliusBrussee/caveman.git", sha };
    const record = { gitCommitSha: sha, entryDeclarations: { strict: true, sourceIsExternal: true } };
    install(home, [
      { name: "caveman", marketplace: "made-up-market", repo: "made-up-owner/market", source, record },
    ]);
    expect(look(await discoverOne(home))).toMatchObject({
      match: { kind: "exact", pluginId: "juliusbrussee--caveman" },
      verdicts: ["COSTS MORE"],
    });
  });

  it("doesn't use the marketplace's repo for a plugin from elsewhere", async () => {
    const home = fakeHome();
    const source = { source: "github", repo: "made-up-owner/caveman" };
    install(home, [
      { name: "caveman", marketplace: "made-up-market", repo: "JuliusBrussee/caveman", source },
    ]);
    expect(look(await discoverOne(home))).toMatchObject({
      match: { kind: "possible" },
      verdicts: ["UNTESTED"],
    });
  });
});

describe("karpathy, where the study tested another file", () => {
  // Its README still gives the old address, which GitHub redirects.
  it.each(["multica-ai", "forrestchang"])("from %s is untested, with the reason", async (owner) => {
    const home = fakeHome();
    const name = "andrej-karpathy-skills";
    install(home, [{ name, marketplace: "karpathy-skills", repo: `${owner}/${name}` }]);
    expect(look(await discoverOne(home))).toEqual({
      match: {
        kind: "not-tested",
        pluginId: "multica-ai--andrej-karpathy-skills",
        reason: "The study tested the repo's CLAUDE.md, not the plugin.",
      },
      evidence: [],
      verdicts: ["UNTESTED"],
    });
  });
});

it("shows the condition of i-have-adhd's verdict", () => {
  const evidence = data.evidence.filter(({ pluginId }) => pluginId === "ayghri--i-have-adhd");
  expect(evidence.map(({ condition }) => condition)).toEqual([
    "always-on mode only",
    "always-on mode only",
  ]);
  expect(judgePlugin(evidence, MODEL)).toMatchObject([
    { verdict: "UNCLEAR", conditions: ["always-on mode only"] },
  ]);
  expect(data.evidence.filter(({ condition }) => condition !== undefined)).toHaveLength(2);
});

it("compares the installed copy with the tested one", async () => {
  const tested = data.evidence.find(({ pluginId }) => pluginId === "juliusbrussee--caveman");
  if (tested?.subject.version == null) throw new Error("caveman has no tested version");
  const { commit, version } = tested.subject;
  const compare = async (record: object) => {
    const home = fakeHome();
    install(home, [
      { name: "caveman", marketplace: "caveman", repo: "JuliusBrussee/caveman", record },
    ]);
    return compareVersion((await discoverOne(home)) ?? {}, tested.subject);
  };
  expect(await compare({ version, gitCommitSha: commit })).toBe("same");
  expect(await compare({ version, gitCommitSha: "0".repeat(40) })).toBe("different");
  expect(await compare({ version })).toBe("same-version");
  expect(await compare({ version: "0.0.1" })).toBe("different");
  expect(await compare({ version: "unknown" })).toBe("unknown");
});
