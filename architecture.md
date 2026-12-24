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
  marketplace?: string;         // "ponytail" in "ponytail@ponytail"
  sourceRepo?: string;          // "owner/repo", lower case, when known
  version?: string;
  kind: "plugin" | "skill";
  scope: "user" | "project" | "other";
  contentHash?: string;         // sha256 of SKILL.md, standalone skills only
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
  | { kind: "possible"; pluginIds: string[] }
  | { kind: "none" };

export interface IndexStore {
  load(opts: { offline: boolean }): Promise<EvidenceIndex>;
}
```

## Discovery

The base folder is `CLAUDE_CONFIG_DIR` if set, else `~/.claude`.

| Source | Facts confirmed on one machine, 2026-12-24 |
|---|---|
| `plugins/installed_plugins.json` | Top-level `version` (was `2`) and `plugins`. Keys look like `name@marketplace`. Each value is a list with `scope`, `installPath`, `version`, `installedAt`, `lastUpdated` |
| `plugins/known_marketplaces.json` | Keyed by marketplace, with `source.source`, and `source.repo` for the one GitHub marketplace seen |
| `skills/*/SKILL.md` | Standalone user skills. No record of where they came from |
| `skills/synced/`, `plugins/synced/` | Folders exist. Contents not studied |
| `.claude/skills/*/SKILL.md` in the project | Project skills. Not checked here; confirm in the docs |

These files are internal to Claude Code and can change. So:

- Put each source behind `DiscoverySource`, with fixtures for every version seen.
- Accept only known `version` values. Otherwise warn and continue.
- First check whether a supported command, such as a JSON plugin list, gives the same data. Prefer it if so.
- Read only. Never modify anything under the base folder.

## Identity

A wrong match is worse than no match.

1. **Exact:** the source repo and plugin name match an entry. When a marketplace lists plugins from other repos, use the plugin's own source from the marketplace manifest, not the marketplace repo.
2. **Exact:** for standalone skills, the content hash matches a known hash.
3. **Possible:** only the name matches. Show "might be X" and don't show a verdict.
4. **None:** `UNTESTED`.

Keep the installed version. If the evidence is for a different version, or the version can't be compared, say so.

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
