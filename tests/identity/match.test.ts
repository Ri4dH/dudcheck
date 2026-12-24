import { describe, expect, it } from "vitest";
import type { DiscoveredPlugin } from "../../src/discovery/types.js";
import {
  type Evidence,
  evidenceFileSchema,
  type PluginEntry,
  pluginFileSchema,
} from "../../src/evidence/schemas.js";
import { compareVersion, evidenceFor, matchPlugin } from "../../src/identity/match.js";
import type { Match } from "../../src/identity/types.js";
import { judgePlugin } from "../../src/verdict/combine.js";
import { evidenceExample, pluginExample } from "../fixtures/examples.js";

const HASH = `sha256:${"a".repeat(64)}`;

const entry = (id: string, changes: Partial<PluginEntry> = {}): PluginEntry =>
  pluginFileSchema.parse({
    ...pluginExample(),
    id,
    name: "tool",
    repo: id.split("--").slice(0, 2).join("/"),
    pluginNames: ["tool"],
    ...changes,
  });

const unknownSource: DiscoveredPlugin = {
  name: "tool",
  marketplace: "market",
  kind: "plugin",
  scope: "user",
};
const plugin = (changes: Partial<DiscoveredPlugin> = {}): DiscoveredPlugin => ({
  ...unknownSource,
  sourceRepo: "author/tool",
  ...changes,
});
const skill = (changes: Partial<DiscoveredPlugin> = {}): DiscoveredPlugin => ({
  name: "tool",
  kind: "skill",
  scope: "user",
  contentHash: HASH,
  ...changes,
});

const TOOL = entry("author--tool");
const EXACT: Match = { kind: "exact", pluginId: "author--tool" };
const possible = (...pluginIds: string[]): Match => ({ kind: "possible", pluginIds });
const NONE: Match = { kind: "none" };

/** Clear evidence, so a verdict that leaks through can't look like UNTESTED. */
const evidence = (pluginId: string): Evidence =>
  evidenceFileSchema.parse({
    ...evidenceExample(),
    pluginId,
    cost: { ratio: 0.8, ci95: [0.7, 0.9] },
  });

interface Case {
  name: string;
  plugin: DiscoveredPlugin;
  entries: PluginEntry[];
  match: Match;
}

const EXACT_CASES: Case[] = [
  { name: "same repo and plugin name", plugin: plugin(), entries: [TOOL], match: EXACT },
  {
    name: "same repo in another case",
    plugin: plugin({ sourceRepo: "Author/Tool" }),
    entries: [TOOL],
    match: EXACT,
  },
  {
    name: "one of several plugins in a repo",
    plugin: plugin({ name: "b", sourceRepo: "author/tools" }),
    entries: [
      entry("author--tools--a", { pluginNames: ["a"] }),
      entry("author--tools--b", { pluginNames: ["b"] }),
    ],
    match: { kind: "exact", pluginId: "author--tools--b" },
  },
  {
    name: "listed under another name by the marketplace",
    plugin: plugin({ name: "alias", manifestName: "tool" }),
    entries: [TOOL],
    match: EXACT,
  },
  {
    name: "a skill with a known hash, whatever its name",
    plugin: skill({ name: "renamed" }),
    entries: [entry("author--tool", { contentHashes: [HASH] }), entry("x--renamed")],
    match: EXACT,
  },
  { name: "the same entry twice", plugin: plugin(), entries: [TOOL, TOOL], match: EXACT },
];

const OTHER_CASES: Case[] = [
  { name: "an empty database", plugin: plugin(), entries: [], match: NONE },
  {
    name: "nothing in common",
    plugin: plugin({ name: "x", sourceRepo: "y/z" }),
    entries: [TOOL],
    match: NONE,
  },
  {
    name: "a fork or copy with the same name",
    plugin: plugin({ sourceRepo: "copycat/tool" }),
    entries: [TOOL],
    match: possible("author--tool"),
  },
  {
    name: "the same name from an unknown source",
    plugin: unknownSource,
    entries: [TOOL],
    match: possible("author--tool"),
  },
  {
    name: "another plugin in the same repo",
    plugin: plugin({ name: "extra" }),
    entries: [TOOL],
    match: NONE,
  },
  {
    name: "another plugin listed under the tested plugin's name",
    plugin: plugin({ manifestName: "extra" }),
    entries: [TOOL],
    match: possible("author--tool"),
  },
  {
    name: "the entry's display name, which isn't a plugin name",
    plugin: plugin({ name: "Display" }),
    entries: [entry("author--tool", { name: "Display" })],
    match: possible("author--tool"),
  },
  {
    name: "a name in another case",
    plugin: plugin({ name: "TOOL" }),
    entries: [TOOL],
    match: possible("author--tool"),
  },
  {
    name: "an entry without confirmed plugin names",
    plugin: plugin(),
    entries: [entry("author--tool", { pluginNames: [] })],
    match: possible("author--tool"),
  },
  {
    name: "two entries that both fit",
    plugin: plugin({ sourceRepo: "author/tools" }),
    entries: [entry("author--tools--b"), entry("author--tools--a"), TOOL],
    match: possible("author--tools--a", "author--tools--b"),
  },
  {
    name: "a hash that two entries have",
    plugin: skill(),
    entries: [
      entry("b--tool", { contentHashes: [HASH] }),
      entry("a--tool", { contentHashes: [HASH] }),
    ],
    match: possible("a--tool", "b--tool"),
  },
  {
    name: "several entries with the name, sorted",
    plugin: unknownSource,
    entries: [entry("c--tool"), entry("a--tool"), entry("b--tool")],
    match: possible("a--tool", "b--tool", "c--tool"),
  },
  {
    name: "a skill with a changed SKILL.md",
    plugin: skill({ contentHash: `sha256:${"b".repeat(64)}` }),
    entries: [entry("author--tool", { contentHashes: [HASH] })],
    match: possible("author--tool"),
  },
  {
    name: "a hash on a plugin, which only counts for skills",
    plugin: { ...unknownSource, name: "x", contentHash: HASH },
    entries: [entry("author--tool", { contentHashes: [HASH] })],
    match: NONE,
  },
  {
    name: "names that exist on every object",
    plugin: plugin({ name: "constructor", manifestName: "__proto__" }),
    entries: [TOOL],
    match: NONE,
  },
];

describe("matchPlugin", () => {
  it.each(EXACT_CASES)("is exact for $name", ({ plugin, entries, match }) => {
    expect(matchPlugin(plugin, entries)).toEqual(match);
  });

  it.each(OTHER_CASES)("isn't exact for $name", ({ plugin, entries, match }) => {
    expect(matchPlugin(plugin, entries)).toEqual(match);
  });
});

describe("evidenceFor", () => {
  it.each(EXACT_CASES)("gives only that entry's evidence for $name", (test) => {
    const match = matchPlugin(test.plugin, test.entries);
    const id = match.kind === "exact" ? match.pluginId : "";
    const all = [...test.entries.map((item) => evidence(item.id)), evidence("someone--else")];
    const found = evidenceFor(match, all);
    expect(new Set(found.map(({ pluginId }) => pluginId))).toEqual(new Set([id]));
    expect(judgePlugin(found)).toMatchObject([{ verdict: "HELPS" }]);
  });

  it.each(OTHER_CASES)("gives no evidence, so no verdict, for $name", ({ plugin, entries }) => {
    const all = entries.map(({ id }) => evidence(id));
    const found = evidenceFor(matchPlugin(plugin, entries), all);
    expect(found).toEqual([]);
    for (const model of [undefined, "claude-opus-5-5"]) {
      expect(judgePlugin(found, model)).toEqual([
        { model: null, modelMatch: null, verdict: "UNTESTED", deciding: [] },
      ]);
    }
  });
});

describe("compareVersion", () => {
  const COMMIT = "0123456789abcdef0123456789abcdef01234567";
  const OTHER = "f".repeat(40);

  it.each([
    // A commit decides, whatever the versions say.
    [{ commit: COMMIT }, null, "same"],
    [{ commit: COMMIT.slice(0, 12) }, null, "same"],
    [{ commit: COMMIT, version: "2.0.0" }, "1.0.0", "same"],
    [{ commit: OTHER, version: "1.0.0" }, "1.0.0", "different"],
    [{ commit: OTHER.slice(0, 12) }, null, "different"],
    // Without one, the versions do.
    [{ version: "1.0.0" }, "1.0.0", "same"],
    [{ version: "v1.0.0" }, "1.0.0", "same"],
    [{ version: "1.0.1" }, "1.0.0", "different"],
    [{ version: "spring" }, "spring", "same"],
    // Not comparable.
    [{ version: "1.0.0" }, null, "unknown"],
    [{ version: "spring" }, "1.0.0", "unknown"],
    [{ version: "a1b2c3d4e5f6" }, "1.0.0", "unknown"],
    [{}, "1.0.0", "unknown"],
    [{}, null, "unknown"],
  ] as const)("%j against version %j is %s", (installed, version, expected) => {
    expect(compareVersion(installed, { commit: COMMIT, version })).toBe(expected);
  });
});
