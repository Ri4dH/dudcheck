import { mkdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { readSettings } from "../../src/settings/settings.js";
import { fakeHome, isWindows, linkFolder, type FakeHome } from "../discovery/helpers.js";

const USER = ".claude/settings.json";
const PROJECT = "project/.claude/settings.json";
const LOCAL = "project/.claude/settings.local.json";
const MANAGED = "managed/managed-settings.json";
const ID = "made-up@market";
const SECRET = "made-up-secret-123";

const read = (home: FakeHome, env = {}) =>
  readSettings(home.ctx, {
    env,
    managedDir: home.path("managed"),
    unreadableManaged: [home.path("policies.plist")],
  });
const plugins = (value: unknown) => ({ enabledPlugins: { [ID]: value } });

describe("precedence", () => {
  it("knows nothing without any files", async () => {
    const settings = await read(fakeHome());
    expect(settings.model).toBeUndefined();
    expect(settings.isDisabled(ID)).toBe(false);
    expect(settings.warnings).toEqual([]);
  });

  it("is user, project, local, managed, lowest first, for each value on its own", async () => {
    const home = fakeHome();
    const model = async () => (await read(home)).model?.id;
    const disabled = async () => (await read(home)).isDisabled(ID);
    home.write(USER, { model: "claude-opus-1", ...plugins(false) });
    expect([await model(), await disabled()]).toEqual(["claude-opus-1", true]);
    home.write(PROJECT, { model: "claude-opus-2", ...plugins(true) });
    expect([await model(), await disabled()]).toEqual(["claude-opus-2", false]);
    home.write(LOCAL, plugins(false));
    expect([await model(), await disabled()]).toEqual(["claude-opus-2", true]);
    home.write(MANAGED, { model: "claude-opus-4", ...plugins(true) });
    expect([await model(), await disabled()]).toEqual(["claude-opus-4", false]);
  });

  it("merges enabledPlugins by plugin", async () => {
    const home = fakeHome();
    home.write(USER, plugins(false));
    home.write(PROJECT, { enabledPlugins: { "other@market": false } });
    const settings = await read(home);
    expect([settings.isDisabled(ID), settings.isDisabled("other@market")]).toEqual([true, true]);
  });

  it("reads administrator files in alphabetical order after the main one", async () => {
    const home = fakeHome();
    home.write(MANAGED, plugins(true));
    home.write("managed/managed-settings.d/20.json", plugins(false));
    home.write("managed/managed-settings.d/10.json", plugins(true));
    home.write("managed/managed-settings.d/.99.json", plugins(true));
    home.write("managed/managed-settings.d/99.txt", plugins(true));
    expect((await read(home)).isDisabled(ID)).toBe(true);
  });

  it("puts ANTHROPIC_MODEL above the files", async () => {
    const home = fakeHome();
    home.write(MANAGED, { model: "claude-opus-4" });
    const { model } = await read(home, { ANTHROPIC_MODEL: "claude-sonnet-5" });
    expect(model?.id).toBe("claude-sonnet-5");
  });

  it("uses only own keys, not ones every object has", async () => {
    const home = fakeHome();
    home.write(USER, "{}");
    expect((await read(home)).isDisabled("constructor")).toBe(false);
  });
});

describe("settings.local.json", () => {
  it.skipIf(isWindows)("is read at the repository's root", async () => {
    const home = fakeHome();
    mkdirSync(home.path("project", ".git"));
    home.write(LOCAL, plugins(false));
    mkdirSync(home.path("project", "sub"));
    const ctx = { ...home.ctx, projectDir: home.path("project", "sub") };
    const settings = await readSettings(ctx, { env: {}, managedDir: home.path("managed") });
    expect(settings.isDisabled(ID)).toBe(true);
  });

  it.skipIf(isWindows)("is read at the main checkout's root in a worktree", async () => {
    const home = fakeHome();
    mkdirSync(home.path("main", ".git", "worktrees", "tree"), { recursive: true });
    home.write("project/.git", `gitdir: ${home.path("main", ".git", "worktrees", "tree")}\n`);
    home.write("main/.claude/settings.local.json", plugins(false));
    expect((await read(home)).isDisabled(ID)).toBe(true);
  });

  it.skipIf(isWindows)("understands a worktree that uses a relative path", async () => {
    const home = fakeHome();
    mkdirSync(home.path("main", ".git", "worktrees", "tree"), { recursive: true });
    home.write("project/.git", "gitdir: ../main/.git/worktrees/tree\n");
    home.write("main/.claude/settings.local.json", plugins(false));
    expect((await read(home)).isDisabled(ID)).toBe(true);
  });

  it("isn't looked for in parent folders outside a repository", async () => {
    const home = fakeHome();
    home.write(LOCAL, plugins(false));
    mkdirSync(home.path("project", "sub"));
    const ctx = { ...home.ctx, projectDir: home.path("project", "sub") };
    const settings = await readSettings(ctx, { env: {}, managedDir: home.path("managed") });
    expect(settings.isDisabled(ID)).toBe(false);
  });
});

describe("files that can't be read", () => {
  it.each([
    ["broken JSON", `{"apiKey": ${SECRET}}`],
    ["a list", `["${SECRET}"]`],
    ["enabledPlugins of the wrong type", { enabledPlugins: SECRET, model: 5 }],
  ])("%s: nothing is guessed, and the contents aren't quoted", async (_, content) => {
    const home = fakeHome();
    home.write(USER, { model: "claude-opus-1", ...plugins(false) });
    home.write(PROJECT, content);
    const settings = await read(home);
    expect(settings.model).toBeUndefined();
    expect(settings.isDisabled(ID)).toBeUndefined();
    expect(settings.warnings).toHaveLength(1);
    expect(settings.warnings[0]).toContain("~/project/.claude/settings.json");
    expect(JSON.stringify(settings)).not.toContain(SECRET);
  });

  it("still uses a value set above the broken file", async () => {
    const home = fakeHome();
    home.write(USER, "{");
    home.write(PROJECT, { model: "claude-opus-2", ...plugins(false) });
    const settings = await read(home);
    expect([settings.model?.id, settings.isDisabled(ID)]).toEqual(["claude-opus-2", true]);
    expect(settings.isDisabled("other@market")).toBeUndefined();
  });

  it.each(["policies.plist", ".claude/remote-settings.json"])(
    "%s has administrator settings dudcheck can't read, so nothing is guessed",
    async (file) => {
      const home = fakeHome();
      home.write(USER, { model: "claude-opus-1", ...plugins(false) });
      home.write(file, SECRET);
      const settings = await read(home);
      expect([settings.model, settings.isDisabled(ID)]).toEqual([undefined, undefined]);
      expect(settings.warnings).toHaveLength(1);
      expect(settings.warnings[0]).not.toContain(SECRET);
    },
  );

  it("reads one file once when the project is the home folder", async () => {
    const home = fakeHome();
    home.write(USER, "{");
    linkFolder(home.dir, home.path("project", "home"));
    const ctx = { ...home.ctx, projectDir: path.join(home.dir) };
    const settings = await readSettings(ctx, { env: {}, managedDir: home.path("managed") });
    expect(settings.warnings).toHaveLength(1);
  });
});

it("doesn't show a model setting that isn't a Claude model", async () => {
  const home = fakeHome();
  home.write(USER, { model: SECRET });
  const settings = await read(home);
  expect(settings.model).toBeUndefined();
  expect(JSON.stringify(settings)).not.toContain(SECRET);
});
