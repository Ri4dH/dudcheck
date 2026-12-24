import { describe, expect, it } from "vitest";
import {
  normalizeRepo,
  repoFromGitUrl,
  repoFromPluginEntry,
  repoFromSource,
} from "../../src/discovery/github.js";

const OWN = { repo: "example/market", hasPluginRoot: false };
const ROOTED = { ...OWN, hasPluginRoot: true };

describe("normalizeRepo", () => {
  it("lower-cases and removes .git", () => {
    expect(normalizeRepo("Example-Org/My.Tool_1.git")).toBe("example-org/my.tool_1");
  });

  it.each([
    ...["", "a", "a/", "/b", "a/b/c", "a/..", "a/.", "a/.git"],
    ...["a b/c", "a/b?x", "a/b\n", "../b"],
  ])("rejects %j", (repo) => {
    expect(normalizeRepo(repo)).toBeUndefined();
  });
});

describe("repoFromGitUrl", () => {
  it.each([
    "https://github.com/Example/Tool",
    "https://github.com/Example/Tool.git",
    "https://GitHub.com/example/tool/",
    "ssh://git@github.com/example/tool.git",
    "git@github.com:Example/tool.git",
  ])("reads %s", (url) => {
    expect(repoFromGitUrl(url)).toBe("example/tool");
  });

  it.each([
    // Other hosts, and hosts that look like GitHub.
    "https://gitlab.com/example/tool.git",
    "https://github.com.evil.example/example/tool",
    "https://evilgithub.com/example/tool",
    "https://github.com@evil.example/example/tool",
    "https://github.com:x@evil.example/example/tool",
    "https://evil.example/github.com/example/tool",
    "https://evil.example\\@github.com/example/tool",
    "https://evil.example#@github.com/example/tool",
    "https://g\u0456thub.com/example/tool",
    "https://\uff47ithub.com/example/tool",
    "git@evil.example:github.com/example/tool",
    "git@github.com.evil.example:example/tool",
    "git@evil.example:x@github.com:example/tool",
    // GitHub, but in a form that isn't a plain repo address.
    "https://user:token@github.com/example/tool",
    "https://github.com:8443/example/tool",
    "https://github.com/example/tool/tree/main",
    "https://github.com/example",
    "https://github.com/example/tool?x=1",
    "https://github.com/example/%74ool",
    "https://github.com/example/../other/tool",
    "https://github.com//example/tool",
    "https:github.com/example/tool",
    "http://github.com/example/tool",
    "git://github.com/example/tool",
    "file:///github.com/example/tool",
    "ssh://other@github.com/example/tool",
    " https://github.com/example/tool",
    "https://github.com/example/tool\n",
    "example/tool",
    "",
  ])("rejects %j", (url) => {
    expect(repoFromGitUrl(url)).toBeUndefined();
  });
});

describe("the repo of a plugin entry", () => {
  it.each([
    [{ source: "github", repo: "Other/Tool", ref: "v2" }, "other/tool"],
    [{ source: "url", url: "https://github.com/other/tool.git", sha: "0" }, "other/tool"],
    [{ source: "git", url: "git@github.com:other/tool.git" }, "other/tool"],
    [{ source: "git-subdir", url: "https://github.com/other/mono", path: "a" }, "other/mono"],
    [{ source: "git-subdir", url: "Other/Mono", path: "a" }, "other/mono"],
    ["./plugins/tool", "example/market"],
    ["./", "example/market"],
    [".", "example/market"],
  ])("is known for %j", (source, repo) => {
    expect(repoFromPluginEntry(source, OWN)).toBe(repo);
  });

  // None of these may fall back to the marketplace's repo.
  it.each([
    [{ source: "url", url: "https://gitlab.com/other/tool.git" }],
    [{ source: "url", url: "other/tool" }],
    [{ source: "github", repo: "not a repo" }],
    [{ source: "github" }],
    [{ source: "npm", package: "@example/tool", repo: "other/tool" }],
    [{ source: "npm", package: "github:other/tool" }],
    [{ source: "pip", package: "tool" }],
    [{ source: "archive", url: "https://github.com/other/tool" }],
    [{ source: "command", command: "tool path" }],
    [{ source: "something-new", repo: "other/tool", url: "https://github.com/other/tool" }],
    [{}],
    [null],
    [undefined],
    [7],
    [["./tool"]],
    ["../outside"],
    ["./a/../../outside"],
    [".\\tool"],
    ["./a\\..\\..\\outside"],
    ["tool"],
    ["other/tool"],
    ["/absolute/tool"],
    ["C:\\tools\\tool"],
    ["https://github.com/other/tool"],
    [""],
  ])("is unknown for %j", (source) => {
    expect(repoFromPluginEntry(source, OWN)).toBeUndefined();
  });

  it("allows a bare folder name only with pluginRoot", () => {
    expect(repoFromPluginEntry("tool", ROOTED)).toBe("example/market");
    expect(repoFromPluginEntry("..", ROOTED)).toBeUndefined();
    expect(repoFromPluginEntry("other/tool", ROOTED)).toBeUndefined();
  });

  it("is unknown for a relative path when the marketplace's own repo is", () => {
    const local = { repo: undefined, hasPluginRoot: true };
    expect(repoFromPluginEntry("./tool", local)).toBeUndefined();
    expect(repoFromPluginEntry({ source: "github", repo: "a/b" }, local)).toBe("a/b");
  });
});

it("reads a marketplace's own source", () => {
  expect(repoFromSource({ source: "github", repo: "Example/Market" })).toBe("example/market");
  expect(repoFromSource({ source: "directory", path: "/srv/market" })).toBeUndefined();
});
