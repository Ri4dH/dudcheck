# Data format

All files are UTF-8 JSON with `schemaVersion: 1`. Unknown keys are errors in `data/`, and ignored when the command reads the index, so that old versions keep working. The `zod` schemas in `src/evidence/` are the source of truth once they exist.

## `data/plugins/<id>.json`

```json
{
  "schemaVersion": 1,
  "id": "dietrichgebert--ponytail",
  "name": "ponytail",
  "repo": "dietrichgebert/ponytail",
  "pluginNames": ["ponytail"],
  "contentHashes": [],
  "homepage": "https://github.com/DietrichGebert/ponytail",
  "authorReply": null
}
```

- `id` is `owner--repo`, plus `--plugin` when a repo has several plugins. Lower case, `[a-z0-9._-]` only. The filename must match.
- `authorReply` is `null` or `{ "text": "...", "url": "...", "date": "YYYY-MM-DD" }`, at most 500 characters.
- `pluginNames` must be confirmed from the repo's plugin manifest at the tested commit, not guessed. Leave it empty if what was tested isn't the plugin, so that the plugin can't get its verdict.
- `notTested` is optional: `{ "pluginNames": [...], "repos": [...], "reason": "..." }`. Use it when a study tested something else in the repo, not the plugin. People with that plugin then see `UNTESTED` with the reason. `repos` lists the entry's `repo` and any old names that redirect to it. `reason` has at most 200 characters.
- `contentHashes` identify a `SKILL.md` by its raw bytes, as `sha256:<hex>`. Fill it only when a single skill was tested. Otherwise one skill would match a whole collection's results.

## `data/evidence/<plugin-id>/<study>--<model>--<comparator>.json`

One comparison from one published study. The numbers here are real.

```json
{
  "schemaVersion": 1,
  "pluginId": "dietrichgebert--ponytail",
  "study": {
    "id": "skill-placebo-v0.1.1",
    "title": "skill-placebo",
    "url": "https://github.com/simonether/skill-placebo",
    "sourceFile": "results/main/claude-code.json",
    "sourceCommit": "caeb74c060f5c9523d101abc926b5a309f85d693",
    "license": "MIT",
    "date": "2026-09-30",
    "relationship": "independent"
  },
  "subject": { "commit": "e3ba2aa6f1e6f0bc4d69eb09c9f0d0a93af56156", "version": "4.10.0" },
  "setup": {
    "agent": "claude-code",
    "agentVersion": "2.1.282",
    "model": "claude-opus-5-5",
    "effort": "medium",
    "activation": "installed-as-documented"
  },
  "comparator": "none",
  "sample": { "tasks": 15, "runsPlugin": 30, "runsComparator": 30 },
  "cost": { "ratio": 0.989, "ci95": [0.809, 1.126] },
  "pass": { "plugin": 0.9, "comparator": 0.867, "diffPp": 3.3, "ciPp95": [0.0, 10.0] },
  "notes": []
}
```

| Field | Rule |
|---|---|
| `relationship` | `independent`, `plugin-author` or `competitor`. Always displayed when not independent |
| `sourceFile` | The file the numbers came from. `null` if there isn't one, as with a blog post |
| `sourceCommit` | Full 40-character commit. `null` if the source isn't in a repo; then `retrievedAt` and `archiveUrl` are required |
| `retrievedAt` | `YYYY-MM-DD`, the day the source was read. Part of `study`. Optional when there is a `sourceCommit` |
| `archiveUrl` | `https` link to an archived copy of the source. Part of `study`. Optional when there is a `sourceCommit` |
| `license` | The source's license. `null` means none was found: the numbers are cited and no files are copied |
| `agent` | Always `claude-code`. Part of `setup`. Other agents are out of scope |
| `comparator` | `none` or `placebo`. Never mix them in one file |
| `condition` | Optional, at most 100 characters. What limits who the result applies to, such as "always-on mode only". Leave it out if nothing does. Every place that shows a verdict shows its condition next to it |
| `activation` | `installed-as-documented` or `forced`. Forced results may not reflect normal use |
| `cost.ratio` | Plugin divided by comparator. Below 1 is cheaper |
| `pass.diffPp` | Plugin minus comparator, in percentage points |
| `cost`, `pass` | `null` if not measured. An interval is `null` if not published. Never estimate one |

Ratios and pass rates have at most 3 decimals and percentage points at most 1, as in the example. Importers round the source's own numbers to that, and must stop if rounding would change a verdict.

## `data/trials/<plugin-id>/<uuid>.json` (version 2)

```json
{
  "schemaVersion": 1,
  "protocol": 1,
  "id": "00000000-0000-4000-8000-000000000000",
  "pluginId": "dietrichgebert--ponytail",
  "pluginCommit": "e3ba2aa6f1e6f0bc4d69eb09c9f0d0a93af56156",
  "contributor": "github-username",
  "relationship": "independent",
  "startedAt": "2027-01-15T10:00:00Z",
  "claudeVersion": "2.1.358",
  "model": "claude-opus-5-5",
  "platform": "darwin-arm64",
  "blocks": [
    {
      "taskId": "example-task",
      "taskHash": "sha256:...",
      "order": ["plugin", "none"],
      "runs": {
        "none":   { "status": "ok", "passed": true, "costUsd": 0.21, "seconds": 95 },
        "plugin": { "status": "ok", "passed": true, "costUsd": 0.20, "seconds": 90 }
      }
    }
  ]
}
```

This example is made up. `status` is `ok`, `timeout`, `turn-limit`, `api-error` or `cost-limit`. Failed and aborted runs must be included. How each status counts is in [methodology.md](methodology.md).

No prompts, transcripts, file paths, machine names or environment values are allowed in this file.

## `index.json`

Generated by `scripts/build-index`, never edited by hand:

```ts
interface EvidenceIndex {
  schemaVersion: 1;
  generatedAt: string;
  dataCommit: string;
  plugins: PluginEntry[];
  evidence: Evidence[];   // published studies, plus pooled trials as study "dudcheck-pool"
}
```

Verdicts are **not** stored in it. The command calculates them, so rules and data stay separate. The website uses the same `verdict/` code.

## Checks on every data PR

- Schema, filename and id rules, and no duplicate study, model and comparator for a plugin.
- `pluginId` exists. URLs are `https`.
- Intervals are ordered and contain the estimate. Pass rates agree with `diffPp` within rounding.
- Run counts are whole numbers above zero.
- A second person compares the numbers with the source.
