import path from "node:path";
import { describe, expect, it } from "vitest";
import { installedPlugins } from "../../src/discovery/installed-plugins.js";
import { type FakeHome, fakeHome, linkFolder } from "./helpers.js";

const INSTALLED = ".claude/plugins/installed_plugins.json";
const KNOWN = ".claude/plugins/known_marketplaces.json";
const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const DATES = { installedAt: "2020-01-01T00:00:00.000Z", lastUpdated: "2020-01-01T00:00:00.000Z" };

const discover = (home: FakeHome) => installedPlugins.discover(home.ctx);

const record = (home: FakeHome, extra: object = {}) => ({
  scope: "user",
  installPath: home.path(".claude/plugins/cache/market/tool/1.0.0"),
  version: "1.0.0",
  ...DATES,
  ...extra,
});

/** Installs `tool@market`, whose marketplace entry has the given source. */
function install(home: FakeHome, pluginSource: unknown, options: Options = {}): void {
  home.write(INSTALLED, { version: 2, plugins: { "tool@market": [record(home, options.record)] } });
  home.write(KNOWN, {
    market: {
      source: options.market ?? { source: "github", repo: "Example/Market" },
      installLocation: home.path(".claude/plugins/marketplaces/market"),
      lastUpdated: DATES.lastUpdated,
    },
  });
  home.write(".claude/plugins/marketplaces/market/.claude-plugin/marketplace.json", {
    name: "market",
    owner: { name: "Example" },
    plugins: [
      { name: "other", source: "./other" },
      { name: "tool", source: pluginSource },
    ],
    ...options.manifest,
  });
}
interface Options {
  record?: object;
  market?: object;
  manifest?: object;
}

const TOOL = { name: "tool", marketplace: "market", kind: "plugin", scope: "user", version: "1.0.0" };

describe("installed plugins", () => {
  it("finds nothing, without a warning, when there is no file or no plugin", async () => {
    const home = fakeHome();
    expect(await discover(home)).toEqual({ plugins: [], warnings: [] });
    home.write(INSTALLED, { version: 2, plugins: {} });
    expect(await discover(home)).toEqual({ plugins: [], warnings: [] });
  });

  it("reads version 2", async () => {
    const home = fakeHome();
    install(home, "./tool", { record: { gitCommitSha: COMMIT } });
    expect(await discover(home)).toEqual({
      plugins: [{ ...TOOL, sourceRepo: "example/market", commit: COMMIT }],
      warnings: [],
    });
  });

  it("reads version 1, which had one record per plugin and no scope", async () => {
    const home = fakeHome();
    install(home, "./tool");
    const { installPath, version } = record(home);
    home.write(INSTALLED, {
      version: 1,
      plugins: { "tool@market": { installPath, version, gitCommitSha: COMMIT, ...DATES } },
    });
    expect(await discover(home)).toEqual({
      plugins: [{ ...TOOL, sourceRepo: "example/market", commit: COMMIT }],
      warnings: [],
    });
  });

  it.each([
    [3, "3"],
    ["2", '"2"'],
    [undefined, "(none)"],
    [{ a: "\u001b[31m" }, '{"a":"\\u001b[31m"}'],
  ])("warns about unknown version %j", async (version, shown) => {
    const home = fakeHome();
    home.write(INSTALLED, { version, plugins: { "tool@market": [record(home)] } });
    expect(await discover(home)).toEqual({
      plugins: [],
      warnings: [
        "Couldn't read ~/.claude/plugins/installed_plugins.json: " +
          `unknown version ${shown}. Update dudcheck, or report it.`,
      ],
    });
  });

  it.each([
    ["empty", ""],
    ["cut off", '{"version":2,'],
    ["a list", []],
    ["without plugins", { version: 2 }],
    ["with a list of plugins", { version: 2, plugins: [] }],
    ["nested too deeply", `{"version":2,"plugins":${"[".repeat(5000)}${"]".repeat(5000)}}`],
    ["too large", JSON.stringify({ version: 2, plugins: {}, x: "x".repeat(5 * 1024 * 1024) })],
  ])("warns once about a file that is %s", async (_name, content) => {
    const home = fakeHome();
    home.write(INSTALLED, content);
    const { plugins, warnings } = await discover(home);
    expect(plugins).toEqual([]);
    expect(warnings).toEqual([
      expect.stringMatching(/^Couldn't read ~\/\.claude\/plugins\/installed_plugins\.json: /),
    ]);
  });

  it("keeps the good entries when others are bad, and names the bad ones safely", async () => {
    const home = fakeHome();
    // Written as text, because an object literal would treat __proto__ specially.
    const good = JSON.stringify([record(home)]);
    home.write(
      INSTALLED,
      `{"version":2,"plugins":{"tool@market":${good},"__proto__":${good},"__proto__@x":${good},` +
        `"constructor@market":${good},"no-marketplace":${good},"a@b@c":${good},` +
        `"\\u001b[31mred@x":${good},` +
        `"../up@x":${good},"object@x":{},"empty@x":[],"wrong@x":[7],"noscope@x":[{}]}}`,
    );
    const { plugins, warnings } = await discover(home);
    expect(plugins.map(({ name }) => name)).toEqual(["tool", "constructor"]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatch(/^Skipped entries in ~.*: .* more\. Update dudcheck/);
    expect(warnings[0]).not.toContain("\u001b");
  });

  it("ignores fields it can't use, but keeps the plugin", async () => {
    const home = fakeHome();
    const extra = { version: "unknown", gitCommitSha: "main", installPath: 5, something: "new" };
    install(home, "./tool", { record: extra });
    const { plugins } = await discover(home);
    const { name, marketplace, kind, scope } = TOOL;
    const expected = { name, marketplace, kind, scope, sourceRepo: "example/market" };
    expect(plugins).toEqual([expected]);

    install(home, "./tool", { record: { version: "1.0\u001b[31m", gitCommitSha: 5 } });
    expect((await discover(home)).plugins).toEqual([expected]);
  });
});

describe("scopes", () => {
  it("includes this project's plugins, not those of other projects", async () => {
    const home = fakeHome();
    const here = home.path("project");
    home.write(INSTALLED, {
      version: 2,
      plugins: {
        "user@m": [record(home)],
        "managed@m": [record(home, { scope: "managed" })],
        "future@m": [record(home, { scope: "future" })],
        "project@m": [record(home, { scope: "project", projectPath: here })],
        "local@m": [record(home, { scope: "local", projectPath: here + path.sep })],
        "elsewhere@m": [record(home, { scope: "project", projectPath: home.path("other") })],
        "parent@m": [record(home, { scope: "project", projectPath: home.dir })],
        "nowhere@m": [record(home, { scope: "project" })],
        "windows@m": [record(home, { scope: "local", projectPath: "C:\\Users\\example\\app" })],
        "network@m": [record(home, { scope: "local", projectPath: "\\\\server\\app" })],
      },
    });
    const { plugins, warnings } = await discover(home);
    expect(plugins.map(({ name, scope }) => [name, scope])).toEqual([
      ["user", "user"],
      ["managed", "other"],
      ["future", "other"],
      ["project", "project"],
      ["local", "project"],
    ]);
    expect(warnings).toEqual([]);
  });

  it("recognises the project through a link", async () => {
    const home = fakeHome();
    linkFolder(home.path("project"), home.path("link"));
    const projectPath = home.path("project");
    home.write(INSTALLED, {
      version: 2,
      plugins: { "tool@m": [record(home, { scope: "project", projectPath })] },
    });
    const ctx = { ...home.ctx, projectDir: home.path("link") };
    expect((await installedPlugins.discover(ctx)).plugins).toHaveLength(1);
  });
});

describe("source repo", () => {
  it("is the plugin's own repo, not the marketplace's", async () => {
    const home = fakeHome();
    install(home, { source: "github", repo: "Author/Tool" });
    expect((await discover(home)).plugins).toEqual([{ ...TOOL, sourceRepo: "author/tool" }]);
  });

  it.each([
    [{ source: "npm", package: "@example/tool" }],
    [{ source: "url", url: "https://github.com.evil.example/author/tool" }],
    [{ source: "new-kind", repo: "author/tool" }],
    [undefined],
  ])("is unknown, without a warning, when the entry has source %j", async (source) => {
    const home = fakeHome();
    install(home, source);
    expect(await discover(home)).toEqual({ plugins: [TOOL], warnings: [] });
  });

  it("is unknown when the marketplace doesn't list the plugin, or lists it twice", async () => {
    const home = fakeHome();
    install(home, "./tool", { manifest: { plugins: [{ name: "other", source: "./other" }, 7] } });
    expect(await discover(home)).toEqual({ plugins: [TOOL], warnings: [] });

    const twice = ["author/tool", "copy/tool", "author/tool"].map((repo) => ({
      name: "tool",
      source: { source: "github", repo },
    }));
    install(home, "./tool", { manifest: { plugins: twice } });
    expect(await discover(home)).toEqual({ plugins: [TOOL], warnings: [] });
  });

  it("is unknown for a relative path in a marketplace that isn't a GitHub clone", async () => {
    const home = fakeHome();
    for (const market of [
      { source: "git", url: "https://gitlab.com/example/market.git" },
      { source: "url", url: "https://github.com/example/market" },
      { source: "settings", name: "market" },
    ]) {
      install(home, "./tool", { market });
      expect(await discover(home)).toEqual({ plugins: [TOOL], warnings: [] });
    }
    install(home, "./tool", { market: { source: "git", url: "git@github.com:Example/M.git" } });
    expect((await discover(home)).plugins).toEqual([{ ...TOOL, sourceRepo: "example/m" }]);
  });

  it("is unknown for marketplaces added from a local folder, which aren't read", async () => {
    const home = fakeHome();
    for (const source of ["directory", "file"]) {
      install(home, { source: "github", repo: "author/tool" }, { market: { source, path: "/x" } });
      expect(await discover(home)).toEqual({ plugins: [TOOL], warnings: [] });
    }
  });

  it("uses the marketplace file's own path, or a single downloaded file", async () => {
    const home = fakeHome();
    install(home, "./tool", { market: { source: "github", repo: "a/b", path: "x/list.json" } });
    const plugins = [{ name: "tool", source: { source: "github", repo: "author/tool" } }];
    home.write(".claude/plugins/marketplaces/market/x/list.json", { plugins });
    expect((await discover(home)).plugins[0]?.sourceRepo).toBe("author/tool");

    const installLocation = home.write(".claude/plugins/marketplaces/market.json", { plugins });
    home.write(KNOWN, { market: { source: { source: "url" }, installLocation } });
    expect((await discover(home)).plugins[0]?.sourceRepo).toBe("author/tool");
  });

  it.each([
    ["", "Couldn't read ~/.claude/plugins/known_marketplaces.json"],
    [[], "Couldn't read ~/.claude/plugins/known_marketplaces.json"],
  ])("warns when the list of marketplaces is broken: %j", async (content, start) => {
    const home = fakeHome();
    install(home, "./tool");
    home.write(KNOWN, content);
    const { plugins, warnings } = await discover(home);
    expect(plugins).toEqual([TOOL]);
    expect(warnings).toEqual([expect.stringContaining(start)]);
  });

  it("warns once per marketplace whose folder or list can't be used", async () => {
    const home = fakeHome();
    const outside = home.write("outside/.claude-plugin/marketplace.json", {
      plugins: [{ name: "tool", source: "./tool" }],
    });
    linkFolder(home.path("outside"), home.path(".claude/plugins/marketplaces/linked"));
    home.write(".claude/plugins/marketplaces/broken/.claude-plugin/marketplace.json", "{");
    home.write(".claude/plugins/marketplaces/odd/.claude-plugin/marketplace.json", { plugins: {} });
    home.write(".claude/plugins/marketplaces/bare/README", "");

    const source = { source: "github", repo: "example/market" };
    const at = (installLocation: string) => ({ source, installLocation });
    const inside = (name: string) => home.path(".claude/plugins/marketplaces", name);
    const known: Record<string, object> = {
      outside: at(path.dirname(path.dirname(outside))),
      windows: at("C:\\Users\\example\\.claude\\plugins\\marketplaces\\market"),
      dots: at(`${inside("market")}/../../../../outside`),
      linked: at(inside("linked")),
      gone: at(inside("gone")),
      broken: at(inside("broken")),
      odd: at(inside("odd")),
      bare: at(inside("bare")),
      up: {
        source: { ...source, path: "../../../../outside/x.json" },
        installLocation: inside("bare"),
      },
    };
    home.write(KNOWN, { ...known, malformed: 7, unused: at("/nowhere") });
    const names = [...Object.keys(known), "malformed", "unlisted"];
    const plugins = names.flatMap((name) => [
      [`tool@${name}`, [record(home)]],
      [`tool2@${name}`, [record(home)]],
    ]);
    home.write(INSTALLED, { version: 2, plugins: Object.fromEntries(plugins) as object });

    const result = await discover(home);
    expect(result.plugins).toHaveLength(names.length * 2);
    expect(result.plugins.filter((plugin) => plugin.sourceRepo !== undefined)).toEqual([]);
    expect(result.warnings).toHaveLength(Object.keys(known).length);
    for (const warning of result.warnings) {
      expect(warning).toMatch(/^Couldn't check where plugins from the marketplace \w+ come from: /);
      expect(warning).not.toContain(home.dir);
    }
  });
});

describe("installed commit", () => {
  const github = { source: "github", repo: "author/tool" };
  const short = COMMIT.slice(0, 12);
  const OLD = "f".repeat(40);

  it.each([
    ["recorded", github, { gitCommitSha: COMMIT.toUpperCase() }, COMMIT],
    ["the version, when nothing else is recorded", github, { version: short }, short],
    ["recorded, when the version agrees", github, { version: short, gitCommitSha: COMMIT }, COMMIT],
    ["the version, when the recorded one is old", github, { version: short, gitCommitSha: OLD }, short],
    ["unknown for a checksum of an archive", { source: "archive" }, { version: short }, undefined],
    ["unknown when the version looks like a date", github, { version: "202001010930" }, undefined],
    ["unknown when shortened", github, { gitCommitSha: COMMIT.slice(0, 20) }, undefined],
  ])("is %s", async (_name, source, extra, expected) => {
    const home = fakeHome();
    install(home, source, { record: extra });
    expect((await discover(home)).plugins[0]?.commit).toBe(expected);
  });
});

describe("the name in the plugin's own manifest", () => {
  const MANIFEST = ".claude/plugins/cache/market/tool/1.0.0/.claude-plugin/plugin.json";

  it("is kept when the marketplace lists the plugin under another name", async () => {
    const home = fakeHome();
    install(home, "./tool");
    home.write(MANIFEST, { name: "real-tool" });
    expect((await discover(home)).plugins).toEqual([
      { ...TOOL, manifestName: "real-tool", sourceRepo: "example/market" },
    ]);

    for (const content of [{ name: "tool" }, { name: "bad name\u001b" }, { name: 7 }, [], "{"]) {
      home.write(MANIFEST, content);
      expect((await discover(home)).plugins[0]).not.toHaveProperty("manifestName");
    }
  });

  it("isn't read from outside the plugin cache", async () => {
    const home = fakeHome();
    home.write("outside/.claude-plugin/plugin.json", { name: "outside" });
    linkFolder(home.path("outside"), home.path(".claude/plugins/cache/market/linked"));
    for (const installPath of [
      home.path("outside"),
      home.path(".claude/plugins/cache/market/linked"),
      "C:\\Users\\example\\.claude\\plugins\\cache\\market\\tool\\1.0.0",
      "\\\\server\\share",
    ]) {
      install(home, "./tool", { record: { installPath } });
      const { plugins, warnings } = await discover(home);
      expect(plugins).toEqual([{ ...TOOL, sourceRepo: "example/market" }]);
      expect(warnings).toEqual([]);
    }
  });
});
