import { describe, expect, it } from "vitest";
import { syncedPlugins, syncedSkills } from "../../src/discovery/synced.js";
import { contentHash } from "../../src/evidence/content-hash.js";
import { fakeHome, isWindows, linkFolder, skillFile } from "./helpers.js";

// Made up, in the shape Claude Code uses: two account ids.
const ACCOUNT = "00000000-0000-4000-8000-000000000001_00000000-0000-4000-8000-000000000002";
const OTHER = "00000000-0000-4000-8000-000000000003_00000000-0000-4000-8000-000000000004";
const SKILLS = `.claude/skills/synced/${ACCOUNT}`;
const PLUGINS = `.claude/plugins/synced/${ACCOUNT}`;

it("finds nothing, without a warning, when nothing is synced", async () => {
  const home = fakeHome();
  const nothing = { plugins: [], warnings: [] };
  expect(await syncedSkills.discover(home.ctx)).toEqual(nothing);
  expect(await syncedPlugins.discover(home.ctx)).toEqual(nothing);
  home.write(`${SKILLS}/manifest.json`, { skills: [] });
  home.write(`${PLUGINS}/manifest.json`, { plugins: [] });
  expect(await syncedSkills.discover(home.ctx)).toEqual(nothing);
  expect(await syncedPlugins.discover(home.ctx)).toEqual(nothing);
});

describe("synced skills", () => {
  it("are found for every account, next to Claude Code's own files", async () => {
    const home = fakeHome();
    home.write(".claude/skills/synced/.bucket-x", "");
    home.write(`${SKILLS}/.last-complete-round`, "");
    home.write(`${SKILLS}/manifest.json`, { lastUpdated: 0, skills: [] });
    home.write(`${SKILLS}/a/SKILL.md`, skillFile("a"));
    home.write(`${SKILLS}/a/nested/SKILL.md`, skillFile("nested"));
    home.write(`.claude/skills/synced/${OTHER}/b/SKILL.md`, skillFile("b"));
    const hash = (name: string) => contentHash(new TextEncoder().encode(skillFile(name)));
    expect(await syncedSkills.discover(home.ctx)).toEqual({
      plugins: ["a", "b"].map((name) => ({
        name,
        kind: "skill",
        scope: "other",
        contentHash: hash(name),
      })),
      warnings: [],
    });
  });

  it("refuses links that lead outside, and never prints the account ids", async () => {
    const home = fakeHome();
    home.write("elsewhere/SKILL.md", skillFile("elsewhere"));
    home.write(`${SKILLS}/big/SKILL.md`, "x".repeat(1024 * 1024 + 1));
    home.write(`${SKILLS}/good/SKILL.md`, skillFile("good"));
    linkFolder(home.path("elsewhere"), home.path(SKILLS, "linked"));
    const { plugins, warnings } = await syncedSkills.discover(home.ctx);
    expect(plugins.map(({ name }) => name)).toEqual(["good"]);
    expect(warnings).toEqual([
      expect.stringContaining("~/.claude/skills/synced/<account>/big/SKILL.md: it is larger"),
      expect.stringContaining("Skipped links in ~/.claude/skills/synced/<account>"),
    ]);
    expect(warnings.join()).not.toContain("0000");
  });
});

describe("synced plugins", () => {
  it("have the version from the manifest, and no source repo", async () => {
    const home = fakeHome();
    home.write(`${PLUGINS}/manifest.json`, { plugins: [{ name: "tool", version: "0.77" }] });
    home.write(`${PLUGINS}/tool.meta.json`, { marketplace_name: "example" });
    home.write(`${PLUGINS}/tool/.claude-plugin/plugin.json`, {
      name: "tool",
      version: "1.2.0",
      repository: "https://github.com/author/tool",
    });
    home.write(`${PLUGINS}/tool/skills/part/SKILL.md`, skillFile("part"));
    home.write(`${PLUGINS}/bare/skills/part/SKILL.md`, skillFile("part"));
    const plugin = { marketplace: "synced", kind: "plugin", scope: "other" };
    expect(await syncedPlugins.discover(home.ctx)).toEqual({
      plugins: [
        { ...plugin, name: "bare" },
        { ...plugin, name: "tool", version: "1.2.0" },
      ],
      warnings: [],
    });
  });

  it("are read from the config folder even when the plugins folder is moved", async () => {
    const home = fakeHome({ CLAUDE_CODE_PLUGIN_CACHE_DIR: "~/moved" });
    home.write(`${PLUGINS}/tool/.claude-plugin/plugin.json`, { name: "tool" });
    expect((await syncedPlugins.discover(home.ctx)).plugins).toHaveLength(1);
  });

  it("keep their folder name when the manifest is broken, with a warning", async () => {
    const home = fakeHome();
    home.write(`${PLUGINS}/tool/.claude-plugin/plugin.json`, "{");
    const { plugins, warnings } = await syncedPlugins.discover(home.ctx);
    expect(plugins).toMatchObject([{ name: "tool" }]);
    expect(warnings).toEqual([
      expect.stringContaining("plugins/synced/<account>/tool/.claude-plugin/plugin.json: it isn't"),
    ]);
  });

  it("refuse links and unsafe names", async () => {
    const home = fakeHome();
    home.write("elsewhere/.claude-plugin/plugin.json", { name: "elsewhere" });
    linkFolder(home.path("elsewhere"), home.path(PLUGINS, "linked"));
    if (!isWindows) home.write(`${PLUGINS}/a\u001bb/.claude-plugin/plugin.json`, { name: "ab" });
    const { plugins, warnings } = await syncedPlugins.discover(home.ctx);
    expect(plugins).toEqual([]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("linked");
    for (const text of ["\u001b", "0000"]) expect(warnings[0]).not.toContain(text);
  });
});
