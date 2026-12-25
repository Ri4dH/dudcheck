import { execFileSync } from "node:child_process";
import { mkdirSync, symlinkSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { skillName } from "../../src/discovery/skill-folder.js";
import { projectSkills, userSkills } from "../../src/discovery/skills.js";
import { contentHash } from "../../src/evidence/content-hash.js";
import { canLinkFiles, fakeHome, isWindows, linkFolder, skillFile } from "./helpers.js";

const bytes = (text: string) => new TextEncoder().encode(text);
const names = (plugins: { name: string }[]) => plugins.map(({ name }) => name);

describe("user skills", () => {
  it("finds nothing, without a warning, when there is no folder or it is empty", async () => {
    const home = fakeHome();
    expect(await userSkills.discover(home.ctx)).toEqual({ plugins: [], warnings: [] });
    mkdirSync(home.path(".claude/skills"), { recursive: true });
    expect(await userSkills.discover(home.ctx)).toEqual({ plugins: [], warnings: [] });
  });

  it("finds each skill with the hash of its raw bytes", async () => {
    const home = fakeHome();
    const content = "---\r\nname: shown\r\n---\r\n";
    home.write(".claude/skills/one/SKILL.md", content);
    home.write(".claude/skills/two/SKILL.md", "No frontmatter.");
    expect(await userSkills.discover(home.ctx)).toEqual({
      plugins: [
        { name: "shown", kind: "skill", scope: "user", contentHash: contentHash(bytes(content)) },
        {
          name: "two",
          kind: "skill",
          scope: "user",
          contentHash: contentHash(bytes("No frontmatter.")),
        },
      ],
      warnings: [],
    });
  });

  it("ignores everything that isn't <name>/SKILL.md", async () => {
    const home = fakeHome();
    for (const file of [
      "SKILL.md",
      "notes.txt",
      "no-skill/README.md",
      "group/nested/SKILL.md",
      ".trash/SKILL.md",
      ".trash/old/SKILL.md",
      "synced/SKILL.md",
      "synced/account/tool/SKILL.md",
    ]) {
      home.write(`.claude/skills/${file}`, skillFile("x"));
    }
    expect(await userSkills.discover(home.ctx)).toEqual({ plugins: [], warnings: [] });
  });

  it("treats a folder with a plugin manifest as a plugin, like Claude Code", async () => {
    const home = fakeHome();
    home.write(".claude/skills/one/SKILL.md", skillFile("x"));
    home.write(".claude/skills/one/.claude-plugin/plugin.json", {
      name: "made-up",
      version: "1.2.0",
      // Nobody checks this field, and copies keep it, so it must not become the source repo.
      repository: "https://github.com/author/made-up",
    });
    home.write(".claude/skills/two/.claude-plugin/plugin.json", {});
    const plugin = { marketplace: "skills-dir", kind: "plugin", scope: "user" };
    expect(await userSkills.discover(home.ctx)).toEqual({
      plugins: [
        { ...plugin, name: "made-up", version: "1.2.0" },
        { ...plugin, name: "two" },
      ],
      warnings: [],
    });
  });

  it("falls back to the plain skill when the plugin manifest is broken", async () => {
    const home = fakeHome();
    home.write(".claude/skills/one/SKILL.md", skillFile("x"));
    home.write(".claude/skills/one/.claude-plugin/plugin.json", "{");
    const { plugins, warnings } = await userSkills.discover(home.ctx);
    expect(plugins).toMatchObject([{ name: "x", kind: "skill" }]);
    expect(warnings).toEqual([
      expect.stringContaining("~/.claude/skills/one/.claude-plugin/plugin.json: it isn't valid"),
    ]);
  });

  it("keeps the good skills when one is too large or not a file", async () => {
    const home = fakeHome();
    home.write(".claude/skills/big/SKILL.md", "x".repeat(1024 * 1024 + 1));
    home.write(".claude/skills/folder/SKILL.md/file", "");
    home.write(".claude/skills/good/SKILL.md", skillFile("good"));
    const { plugins, warnings } = await userSkills.discover(home.ctx);
    expect(names(plugins)).toEqual(["good"]);
    expect(warnings).toEqual([
      "Couldn't read ~/.claude/skills/big/SKILL.md: it is larger than 1 MB, so it was skipped.",
      expect.stringContaining("~/.claude/skills/folder/SKILL.md: it isn't a regular file"),
    ]);
  });

  // Windows doesn't allow these names.
  it.skipIf(isWindows)("skips folders whose names could disguise something", async () => {
    const home = fakeHome();
    for (const name of ["a\u001b[31mb", "a\u200bb", "a<b"]) {
      home.write(`.claude/skills/${name}/SKILL.md`, skillFile("x"));
    }
    const { plugins, warnings } = await userSkills.discover(home.ctx);
    expect(plugins).toEqual([]);
    expect(warnings).toEqual([expect.stringContaining("hidden or unsafe characters: ")]);
    for (const hidden of ["\u001b", "\u200b"]) expect(warnings[0]).not.toContain(hidden);
  });

  it.skipIf(isWindows)("doesn't wait on a pipe called SKILL.md", async () => {
    const home = fakeHome();
    mkdirSync(home.path(".claude/skills/pipe"), { recursive: true });
    execFileSync("mkfifo", [home.path(".claude/skills/pipe/SKILL.md")]);
    const { plugins, warnings } = await userSkills.discover(home.ctx);
    expect(plugins).toEqual([]);
    expect(warnings).toEqual([expect.stringContaining("regular file")]);
  });
});

describe("links", () => {
  it("follows links to skill folders elsewhere, as Claude Code does, and says so", async () => {
    const home = fakeHome();
    home.write("shared/tool/SKILL.md", skillFile("tool"));
    home.write(".claude/skills/real/SKILL.md", skillFile("real"));
    linkFolder(home.path("shared/tool"), home.path(".claude/skills/tool"));
    linkFolder(home.path(".claude/skills/real"), home.path(".claude/skills/same"));
    linkFolder(home.path("gone"), home.path(".claude/skills/broken"));
    linkFolder(home.path(".claude/skills/loop"), home.path(".claude/skills/loop"));
    const { plugins, warnings } = await userSkills.discover(home.ctx);
    expect(names(plugins)).toEqual(["real", "real", "tool"]);
    expect(warnings).toEqual([
      "~/.claude/skills has links to folders elsewhere: tool. " +
        "They were included, because Claude Code loads them too.",
    ]);
  });

  it.skipIf(!canLinkFiles)("never reads a SKILL.md that is a link out of its folder", async () => {
    const home = fakeHome();
    const secret = home.write("private/secret", "secret");
    home.write(".claude/skills/bad/x", "");
    symlinkSync(secret, home.path(".claude/skills/bad/SKILL.md"), "file");
    const inside = home.write(".claude/skills/good/docs/SKILL.md", skillFile("good"));
    symlinkSync(inside, home.path(".claude/skills/good/SKILL.md"), "file");
    const { plugins, warnings } = await userSkills.discover(home.ctx);
    expect(names(plugins)).toEqual(["good"]);
    expect(warnings).toEqual([
      "Couldn't read ~/.claude/skills/bad/SKILL.md: " +
        "it is a link to a file outside the skill's folder.",
    ]);
  });
});

describe("project skills", () => {
  const skill = (folder: string, name: string) => `${folder}/.claude/skills/${name}/SKILL.md`;

  it("finds nothing, without a warning, when the project has none or doesn't exist", async () => {
    const home = fakeHome();
    const nothing = { plugins: [], warnings: [] };
    expect(await projectSkills.discover(home.ctx)).toEqual(nothing);
    const ctx = { ...home.ctx, projectDir: home.path("gone") };
    expect(await projectSkills.discover(ctx)).toEqual(nothing);
  });

  it("includes parent folders up to the repository's root, but not subfolders", async () => {
    const home = fakeHome();
    home.write("project/.git/HEAD", "");
    for (const [folder, name] of [
      ["project/packages/app", "here"],
      ["project/packages", "parent"],
      ["project", "root"],
      [".", "above"],
      ["project/packages/app/sub", "below"],
    ] as const) {
      home.write(skill(folder, name), skillFile(name));
    }
    const ctx = { ...home.ctx, projectDir: home.path("project/packages/app") };
    const { plugins, warnings } = await projectSkills.discover(ctx);
    expect(names(plugins)).toEqual(["here", "parent", "root"]);
    expect(new Set(plugins.map(({ scope }) => scope))).toEqual(new Set(["project"]));
    expect(warnings).toEqual([]);
  });

  it("stops at the root of a linked worktree, where .git is a file", async () => {
    const home = fakeHome();
    home.write(".git/HEAD", "");
    home.write("project/.git", "gitdir: elsewhere");
    home.write(skill("project", "in"), skillFile("in"));
    home.write(skill(".", "out"), skillFile("out"));
    expect(names((await projectSkills.discover(home.ctx)).plugins)).toEqual(["in"]);
  });

  it("only looks in the project folder outside a repository", async () => {
    const home = fakeHome();
    home.write(skill("project", "parent"), skillFile("parent"));
    home.write(skill("project/sub", "here"), skillFile("here"));
    const ctx = { ...home.ctx, projectDir: home.path("project/sub") };
    expect(names((await projectSkills.discover(ctx)).plugins)).toEqual(["here"]);
  });

  it("loads skills-folder plugins from the project folder only", async () => {
    const home = fakeHome();
    home.write("project/.git/HEAD", "");
    for (const folder of ["project", "project/sub"]) {
      const name = `in-${folder.slice(-3)}`;
      home.write(`${folder}/.claude/skills/p/.claude-plugin/plugin.json`, { name });
      home.write(skill(folder, "p"), skillFile("plain"));
    }
    const ctx = { ...home.ctx, projectDir: home.path("project/sub") };
    expect((await projectSkills.discover(ctx)).plugins).toMatchObject([
      { name: "in-sub", kind: "plugin", marketplace: "skills-dir", scope: "project" },
      { name: "plain", kind: "skill", scope: "project" },
    ]);
  });

  it("doesn't count the user's own skills as project skills", async () => {
    const home = fakeHome();
    home.write(skill(".", "mine"), skillFile("mine"));
    const ctx = { ...home.ctx, projectDir: home.dir };
    expect((await projectSkills.discover(ctx)).plugins).toEqual([]);

    linkFolder(home.path(".claude/skills"), home.path("project/.claude/skills"));
    expect((await projectSkills.discover(home.ctx)).plugins).toEqual([]);
  });
});

describe("skillName", () => {
  const withName = (line: string) =>
    skillName(bytes(`---\ndescription: x\n${line}\n---\nname: no\n`));

  it.each([
    ["name: tool", "tool"],
    ["name:   my tool  ", "my tool"],
    ['name: "tool"', "tool"],
    ["name: 'tool' # comment", "tool"],
    ["name: tool # comment", "tool"],
    ["name: tool#1", "tool#1"],
  ])("reads %j", (line, expected) => {
    expect(withName(line)).toBe(expected);
  });

  it.each([
    "name:",
    "name: |",
    "name: >-",
    "name: [a]",
    "name: {a: b}",
    "name: &a tool",
    "name: *a",
    "name: a: b",
    'name: "a\\u001b"',
    "name: 'unfinished",
    "name: a\u001b[31m",
    `name: ${"x".repeat(101)}`,
    "names: tool",
    "  name: nested",
  ])("leaves %j to the folder name", (line) => {
    expect(withName(line)).toBeUndefined();
  });

  it("needs complete frontmatter at the very start", () => {
    expect(skillName(bytes("\ufeff---\r\nname: tool\r\n---\r\n"))).toBe("tool");
    for (const text of ["", "name: x", "\n---\nname: x\n---\n", "---\nname: x\n", "---"]) {
      expect(skillName(bytes(text))).toBeUndefined();
    }
  });
});
