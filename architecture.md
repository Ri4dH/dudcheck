# Architecture

## Stack

| Area | Choice | Reason |
|---|---|---|
| Language | TypeScript, strict, ES modules | Runs through `npx`; many people can contribute |
| Runtime | Node.js 22 or newer | Oldest line still receiving releases in December 2026 |
| Arguments and colour | `node:util` (`parseArgs`, `styleText`) | No dependency needed |
| Validation | `zod` | One definition gives types, checks and JSON Schema |
| Tests | `vitest` | |
| Data | JSON files in the Git repo | Reviewable by PR, no server cost |
| Website | Static pages generated from the index, on GitHub Pages | Same |

Aim for `zod` as the only runtime dependency: `npx` start-up time and supply-chain risk both matter here. Commit the lockfile.

## Repository layout

```
src/
  cli/          argument parsing, one file per command, terminal output
  discovery/    find installed plugins and skills
  identity/     match a discovered plugin to a database entry
  evidence/     schemas, index loading, cache
  verdict/      verdict rules (pure functions)
  stats/        bootstrap and pooling (version 2)
  trial/        trial runner (version 2)
data/
  plugins/      one file per plugin
  evidence/     one file per study and plugin
  trials/       one file per submitted trial (version 2)
tasks/          one folder per task (version 2)
scripts/        build-index, validate-data, build-site, importers
site/           templates
tests/          fixtures and tests
docs/           this specification and contributor guides
```

Keep files under 500 lines. `verdict/` and `stats/` do no input or output.

## Data flow

```
data/*.json --validate--> build-index --> index.json --> GitHub Pages
                                                           |
installed plugins --discovery--> identity --match--> verdict --> terminal / JSON
```

## Core interfaces

```ts
export interface DiscoveredPlugin {
  name: string;                 // "ponytail"
  manifestName?: string;        // the plugin's own name, when it differs from `name`
  marketplace?: string;         // "ponytail" in "ponytail@ponytail"
  sourceRepo?: string;          // "owner/repo", lower case, when known
  version?: string;
  commit?: string;              // 40 hex digits, or 12 when that is all Claude Code recorded
  kind: "plugin" | "skill";
  scope: "user" | "project" | "other";
  contentHash?: string;         // sha256 of SKILL.md, standalone skills only
}

export interface DiscoveryContext {
  configDir: string;            // CLAUDE_CONFIG_DIR, else ~/.claude
  pluginsDir: string;           // CLAUDE_CODE_PLUGIN_CACHE_DIR, else plugins/ in configDir
  projectDir: string;           // project to check
  homeDir: string;              // only used to shorten paths in warnings
}

export interface DiscoverySource {
  readonly id: string;
  discover(ctx: DiscoveryContext): Promise<DiscoveryResult>;
}

export interface DiscoveryResult {
  plugins: DiscoveredPlugin[];
  warnings: string[];           // unreadable or unknown files; never thrown
}

export type Match =
  | { kind: "exact"; pluginId: string }
  | { kind: "not-tested"; pluginId: string; reason: string }
  | { kind: "possible"; pluginIds: string[] }
  | { kind: "none" };

export type VersionComparison = "same" | "same-version" | "different" | "unknown";

export interface IndexStore {
  load(opts: { offline: boolean }): Promise<EvidenceIndex>;
}
```

## Discovery

The base folder is `CLAUDE_CONFIG_DIR` if set, else `~/.claude`. `CLAUDE_CODE_PLUGIN_CACHE_DIR` moves `plugins/`, except `plugins/synced/`.

| Source | Facts confirmed on one machine, in the docs or in published Claude Code packages, 2026-12-24 |
|---|---|
| `plugins/installed_plugins.json` | Top-level `version` (`1` or `2`) and `plugins`. Keys look like `name@marketplace`. Each value is a list with `scope`, `installPath`, `version`, `installedAt`, `lastUpdated`. Records may also have `gitCommitSha`, and `projectPath` for project and local scope. Version 1 has one record per plugin and no scope |
| `plugins/known_marketplaces.json` | Keyed by marketplace, with `source.source`, and `source.repo` for the one GitHub marketplace seen |
| `skills/*/SKILL.md` | Standalone user skills. No record of where they came from |
| `skills/synced/`, `plugins/synced/` | Downloaded from a claude.ai account, as `synced/<account>/<name>/`. The account folder contains account ids: never print it. No source repo is recorded |
| `.claude/skills/*/SKILL.md` in the project | Project skills, also in parent folders up to the repository root ([docs](https://code.claude.com/docs/en/skills.md)). Skills in subfolders load only once Claude works there, so they aren't listed |

These files are internal to Claude Code and can change. So:

- Put each source behind `DiscoverySource`, with fixtures for every version seen.
- Accept only known `version` values. Otherwise warn and continue.
- Don't use `claude plugin list --json` for now ([docs](https://code.claude.com/docs/en/plugins/cli-reference.md#plugin-list)). It has no commit, source repo or plain skills, and running `claude` can make its own network requests, which [security.md](security.md) rules out for `scan`.
- Read only. Never modify anything under the base folder.

## Settings (milestone 5)

`scan` needs two values from Claude Code's settings files: `model`, and `enabledPlugins`, which maps `name@marketplace` to `true` or `false`. The files are `settings.json` in the base folder, and `.claude/settings.json` and `.claude/settings.local.json` in the project. Confirm the order of precedence, and any administrator settings, in the official docs.

- These files can hold secrets. Take only those two values. Never print, cache or log anything else.
- Never pass on an error from `JSON.parse`, because it can quote the file. Say only which file couldn't be read. `readJson()` already does this.
- A plugin set to `false` stays in the list, marked "(disabled)".
- If the settings can't be read, leave out the label. Don't guess.

## Identity

A wrong match is worse than no match.

1. **Exact:** the source repo and plugin name match an entry. When a marketplace lists plugins from other repos, use the plugin's own source from the marketplace manifest, not the marketplace repo. The name in the plugin's own manifest decides when it can be read, because a marketplace can list a plugin under any name.
2. **Exact:** for standalone skills, the content hash matches a known hash.
3. **Possible:** only the name matches, or several entries fit equally well. Show "might be X" and don't show a verdict.
4. **None:** `UNTESTED`.

Check one more case before "possible". **Not tested:** the plugin comes from an entry's repo, but the study tested something else there (`notTested` in [data-format.md](data-format.md)). Show `UNTESTED` with the reason, never "might be".

Get evidence only through `evidenceFor()`, which returns nothing unless the match is exact.

Keep the installed version and commit. `compareVersion()` gives `same` only for the same commit. If the version is the same but no commit was recorded, it gives `same-version`: show the verdict and say "same version, commit unknown", because authors can change code without changing the version. If the evidence is for a different version, or the version can't be compared, say so.

## Index loading

1. Use the cache if it is under 24 hours old.
2. Otherwise download the index over HTTPS, with a 5-second timeout and a 10 MB limit, and validate it.
3. If that fails, use the old cache, then the copy bundled in the npm package. Print its age.

Cache in the operating system's user cache folder. Write to a temporary file, then rename it.

## Quality bar

- Unit tests for every verdict rule and for the boundaries between them.
- Fixture tests for discovery: normal, empty, missing, malformed, unknown version.
- `scan` with a cached index finishes in under one second on an 8 GB M1 Mac.
- Tests never call a model. The trial runner uses a stand-in `claude` program.
- CI on macOS, Linux and Windows, on each supported Node.js version.
