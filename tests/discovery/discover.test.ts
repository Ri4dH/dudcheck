import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  createDiscoveryContext,
  DISCOVERY_SOURCES,
  discoverPlugins,
} from "../../src/discovery/discover.js";
import type { DiscoveredPlugin, DiscoverySource } from "../../src/discovery/types.js";
import { fakeHome, linkFolder, skillFile } from "./helpers.js";

const homeDir = path.resolve("/home/example");
const cwd = path.resolve("/work/app");
const context = (env: Record<string, string | undefined> = {}, projectDir?: string) =>
  createDiscoveryContext({ env, homeDir, cwd, ...(projectDir !== undefined && { projectDir }) });

describe("createDiscoveryContext", () => {
  it("uses ~/.claude and the current folder by default", () => {
    const configDir = path.join(homeDir, ".claude");
    const expected = {
      configDir,
      pluginsDir: path.join(configDir, "plugins"),
      projectDir: cwd,
      homeDir,
    };
    expect(context()).toEqual(expected);
    expect(context({ CLAUDE_CONFIG_DIR: "", CLAUDE_CODE_PLUGIN_CACHE_DIR: "" })).toEqual(expected);
  });

  it("follows CLAUDE_CONFIG_DIR and CLAUDE_CODE_PLUGIN_CACHE_DIR", () => {
    const configDir = path.resolve("/srv/claude");
    expect(context({ CLAUDE_CONFIG_DIR: configDir })).toMatchObject({
      configDir,
      pluginsDir: path.join(configDir, "plugins"),
    });
    expect(context({ CLAUDE_CONFIG_DIR: "relative" }).configDir).toBe(path.join(cwd, "relative"));
    expect(context({ CLAUDE_CODE_PLUGIN_CACHE_DIR: "~/moved" })).toMatchObject({
      configDir: path.join(homeDir, ".claude"),
      pluginsDir: path.join(homeDir, "moved"),
    });
  });

  it("resolves the project folder against the current one", () => {
    expect(context({}, "../other").projectDir).toBe(path.resolve("/work/other"));
  });
});

const fake = (
  id: string,
  plugins: DiscoveredPlugin[],
  warnings: string[] = [],
): DiscoverySource => ({ id, discover: () => Promise.resolve({ plugins, warnings }) });
const skill = (name: string, scope: DiscoveredPlugin["scope"], contentHash = "sha256:1") =>
  ({ name, kind: "skill", scope, contentHash }) as const;

describe("discoverPlugins", () => {
  const ctx = context();

  it("keeps the other results when a source fails, without showing the error's text", async () => {
    const failing: DiscoverySource = {
      id: "broken",
      discover: () => Promise.reject(new Error("/home/example/private")),
    };
    const throwing: DiscoverySource = {
      id: "worse",
      discover: () => {
        throw new Error("at once");
      },
    };
    const good = fake("good", [skill("a", "user")], ["careful"]);
    const { plugins, warnings } = await discoverPlugins(ctx, [failing, throwing, good]);
    expect(plugins).toEqual([skill("a", "user")]);
    expect(warnings).toEqual([
      expect.stringContaining("Couldn't check broken:"),
      expect.stringContaining("Couldn't check worse:"),
      "careful",
    ]);
    expect(warnings.join()).not.toContain("private");
  });

  it("merges the same copy from several scopes, but keeps different ones", async () => {
    const plugins = [
      skill("a", "other"),
      skill("a", "project"),
      skill("a", "user"),
      skill("a", "project", "sha256:2"),
      skill("B", "other"),
    ];
    const expected = [
      skill("B", "other"),
      skill("a", "user"),
      skill("a", "project", "sha256:2"),
    ];
    expect((await discoverPlugins(ctx, [fake("x", plugins)])).plugins).toEqual(expected);
    const reversed = [...plugins].reverse();
    expect((await discoverPlugins(ctx, [fake("x", reversed)])).plugins).toEqual(expected);
  });

  it("removes repeated warnings and limits the number per source", async () => {
    const many = Array.from({ length: 50 }, (_, index) => `problem ${String(index)}`);
    const { warnings } = await discoverPlugins(ctx, [
      fake("one", [], many),
      fake("two", [], ["same", "same"]),
    ]);
    expect(warnings).toHaveLength(22);
    expect(warnings.slice(19)).toEqual(["problem 19", "30 more problems in one.", "same"]);
  });

  it("has a source for every place in architecture.md, and reads them all", async () => {
    expect(DISCOVERY_SOURCES.map(({ id }) => id)).toEqual([
      "installed-plugins",
      "synced-plugins",
      "user-skills",
      "project-skills",
      "synced-skills",
    ]);
    const home = fakeHome();
    home.write(".claude/plugins/installed_plugins.json", {
      version: 2,
      plugins: { "installed@market": [{ scope: "user", installPath: "C:\\Users\\example\\x" }] },
    });
    home.write(".claude/plugins/synced/account/synced/.claude-plugin/plugin.json", {});
    home.write(".claude/skills/user/SKILL.md", "user");
    home.write(".claude/skills/synced/account/web/SKILL.md", "web");
    home.write("project/.claude/skills/project/SKILL.md", "project");
    const { plugins, warnings } = await discoverPlugins(home.ctx);
    const names = plugins.map(({ name }) => name);
    expect(names).toEqual(["installed", "project", "synced", "user", "web"]);
    expect(warnings).toEqual([]);
  });

  it("lists a skill once when several places link to it", async () => {
    const home = fakeHome();
    home.write("shared/tool/SKILL.md", skillFile("tool"));
    linkFolder(home.path("shared/tool"), home.path(".claude/skills/tool"));
    linkFolder(home.path("shared/tool"), home.path("project/.claude/skills/tool"));
    const { plugins, warnings } = await discoverPlugins(home.ctx);
    expect(plugins).toMatchObject([{ name: "tool", scope: "user" }]);
    expect(warnings).toHaveLength(2);
  });
});
