import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { validateData } from "../../scripts/lib/validate-data.js";
import type { CliContext } from "../../src/cli/context.js";
import { run } from "../../src/cli/run.js";
import { cacheFolder } from "../../src/evidence/index-store.js";
import type { Evidence, EvidenceIndex } from "../../src/evidence/schemas.js";
import type { FakeHome } from "../discovery/helpers.js";

const data = validateData(fileURLToPath(new URL("../../data", import.meta.url)));

// One study's data, so that these tests stay the same when more evidence is added.
const evidence = data.evidence.filter(({ study }) => study.id === "skill-placebo-v0.1.1");
const plugins = data.plugins.filter(({ id }) => evidence.some(({ pluginId }) => pluginId === id));

/** Real files from data/ as an index, which a test can change. */
export const realIndex = (): EvidenceIndex =>
  structuredClone({
    schemaVersion: 1,
    generatedAt: "2026-12-24T00:00:00Z",
    dataCommit: "a".repeat(40),
    plugins,
    evidence,
  });

export function evidenceOf(index: EvidenceIndex, pluginId: string): Evidence {
  const found = index.evidence.find(
    (item) => item.pluginId === pluginId && item.comparator === "none",
  );
  if (found === undefined) throw new Error(`no evidence for ${pluginId}`);
  return found;
}

export interface Install {
  name: string;
  /** "Owner/Repo" on GitHub */
  repo: string;
  record?: object;
}

/** Installs made-up copies, each from a marketplace with the plugin's own name. */
export function install(home: FakeHome, installs: Install[]): void {
  const plugins: Record<string, unknown> = {};
  const known: Record<string, unknown> = {};
  for (const { name, repo, record } of installs) {
    const installLocation = home.path(".claude", "plugins", "marketplaces", name);
    plugins[`${name}@${name}`] = [{ scope: "user", version: "0.0.1", ...record }];
    known[name] = { source: { source: "github", repo }, installLocation };
    home.write(`.claude/plugins/marketplaces/${name}/.claude-plugin/marketplace.json`, {
      name,
      plugins: [{ name, source: "./" }],
    });
  }
  home.write(".claude/plugins/installed_plugins.json", { version: 2, plugins });
  home.write(".claude/plugins/known_marketplaces.json", known);
}

export interface RunOptions {
  /** What the download gives. Default: the real data. `null`: there is no connection */
  index?: EvidenceIndex | null;
  bundled?: EvidenceIndex;
  env?: Record<string, string>;
  isTerminal?: boolean;
}

export async function runCli(home: FakeHome, args: string[], options: RunOptions = {}) {
  const { index = realIndex(), bundled, env = {}, isTerminal = false } = options;
  let stdout = "";
  let stderr = "";
  const requests: string[] = [];
  if (bundled !== undefined) writeFileSync(home.path("bundled.json"), JSON.stringify(bundled));
  const ctx: CliContext = {
    env,
    homeDir: home.dir,
    cwd: home.path("project"),
    platform: "linux",
    managedDir: home.path("managed"),
    unreadableManaged: [],
    bundledFile: home.path("bundled.json"),
    isTerminal,
    stdout: (text) => (stdout += text),
    stderr: (text) => (stderr += text),
    download: (url) => {
      requests.push(url);
      return Promise.resolve(
        index === null
          ? { status: "failed", problem: "the connection failed" }
          : { status: "ok", bytes: Buffer.from(JSON.stringify(index)) },
      );
    },
    now: Date.now,
  };
  const code = await run(args, ctx);
  return { code, stdout, stderr, requests, cacheDir: cacheFolder("linux", env, home.dir) };
}

export const CAVEMAN: Install = { name: "caveman", repo: "JuliusBrussee/caveman" };
export const PONYTAIL: Install = { name: "ponytail", repo: "DietrichGebert/ponytail" };
export const ADHD: Install = { name: "i-have-adhd", repo: "ayghri/i-have-adhd" };
export const KARPATHY: Install = {
  name: "andrej-karpathy-skills",
  repo: "multica-ai/andrej-karpathy-skills",
};
export const UNKNOWN: Install = { name: "my-plugin", repo: "made-up-owner/my-plugin" };
