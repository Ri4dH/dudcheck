# Command line

Run with `npx dudcheck`. No install, no account.

## `dudcheck` (same as `dudcheck scan`)

Finds installed plugins and skills, matches them locally and prints one row for each with something to say, or one row per model when the verdict isn't for the user's own model.

The rows below use real seed evidence. The five plugins and the user's model are an example.

```
dudcheck: 5 plugins found, 3 with evidence for Claude Opus 5.5

  COSTS MORE  caveman                 +14% cost, no proven gain in pass rate  30 runs
  UNCLEAR     i-have-adhd             +2% cost, too few runs to tell          30 runs
              always-on mode only
  UNCLEAR     ponytail                -1% cost, too few runs to tell          30 runs  (disabled)
  UNTESTED    andrej-karpathy-skills
              The study tested the repo's CLAUDE.md, not the plugin.
  UNTESTED    1 with no evidence yet (--all lists them)

  Tested with: Claude Opus 5.5, on short standard tasks
  Not the version or commit you have: caveman, i-have-adhd, ponytail
  Details: dudcheck show caveman
```

Rules:

- Sort: `HURTS`, `COSTS MORE`, `MIXED`, `CONFLICTING`, `DUD`, `HELPS`, `UNCLEAR`, `UNTESTED`. A plugin with several rows keeps them together, closest model first, and the first of its verdicts in this order places it.
- Plugins with no evidence share one line at the end, which counts them. An `UNTESTED` plugin with a specific reason keeps its own row: the study tested something else in its repo, only the name matches an entry, or it was only compared with a placebo. `--all` lists every plugin, and `--json` always does.
- The first line always says how many plugins have evidence.
- Always print the model. If the user's model isn't known, or only other models have evidence, print one row per model and name the model in each row. An alias such as `opus` counts as not known, because the model it stands for changes, but its family is listed first.
- `CONFLICTING` means clear results disagree on the same exact model, including `MIXED` results in opposite directions. List every result with its study, and each `MIXED` one with its direction: "MIXED, better but dearer (study name)". Different verdicts on different models are separate rows.
- Show a verdict's `condition` next to it, everywhere a verdict appears: `scan`, `show`, `--json` and `--share`. Do the same with the author's reply, and when a study isn't independent or forced the plugin on.
- If a study tested something else in the plugin's repo, show `UNTESTED` and the entry's reason. Don't say "might be". The evidence itself is in `show`.
- If the installed version equals the tested one but its commit isn't recorded, show the verdict and say "same version, commit unknown".
- Keep disabled plugins in the list, marked "(disabled)". If the settings can't be read, leave out the label.
- Say "too few runs to tell" only when that is the reason. Otherwise name what is missing, such as "pass rate not measured".
- `runs` is per arm. If several studies agree, the row quotes the one with the most runs and says how many more there are.
- Use words as well as colour. Respect `NO_COLOR`, and drop colour when output isn't a terminal.
- Never tell the user to uninstall something. Report the evidence.
- Warnings, such as the age of old evidence, go to stderr. With `--json` they are in `warnings` instead.

| Flag | Default | Meaning |
|---|---|---|
| `--model <id>` | From `ANTHROPIC_MODEL` or Claude Code's settings if set, else ask nothing and show one verdict per model | Show the verdict for this model if it has evidence |
| `--all` | off | List every plugin with no evidence, instead of counting them |
| `--json` | off | Machine-readable output, no other text on stdout |
| `--offline` | off | Use the cached or bundled index only |
| `--path <dir>` | current directory | Project to check for project-level plugins |
| `--share` | off | Write a summary card as `dudcheck-card.svg` in the current folder. Only plugins with evidence appear on it. It never replaces a file |

`--help` and `--version` make no request.

## `dudcheck show <plugin>`

Every piece of evidence for one plugin, including evidence for something else in its repo, with the reason it isn't about the plugin: comparator, condition, model, plugin commit, runs, tasks, cost change and pass-rate change with intervals, date, source link, author's reply if any. Accepts `--json` and `--offline`.

`<plugin>` is an entry id, `owner/repo`, or a plugin name. If a repo or name fits one entry for a plugin and others for parts of its repo, it shows the plugin's and names the others. A name that is still ambiguous lists the choices and exits 2.

## `dudcheck trial <plugin>` (version 2)

Runs the tasks that most need data for this plugin and model. See [trials.md](trials.md).

```
Trial: ponytail @ e3ba2aa on claude-opus-5-5
  2 tasks x 2 arms = 4 runs
  Estimated cost: $0.80 at API list prices (counts toward your plan or API bill)
  This runs the plugin's own code on your computer. Source: github.com/DietrichGebert/ponytail

Run it? [y/N]
```

The estimate is illustrative: about $0.20 a run in the seed study. The real command calculates it from past runs of the same tasks.

| Flag | Default | Meaning |
|---|---|---|
| `--tasks <n>` | 2 | Number of tasks |
| `--placebo` | off | Add a third arm with neutral text |
| `--max-cost-usd <n>` | 1.5 x the estimate | Stop starting runs past this |
| `--yes` | off | Skip the question. Refused unless `--max-cost-usd` is also given |

## `dudcheck submit <file>` (version 2)

Validates a trial file, shows exactly what will be published, and prints the steps to open a pull request. It doesn't need or ask for a GitHub token.

## Exit codes

| Code | Meaning |
|---|---|
| 0 | Finished. Verdicts don't change the exit code |
| 1 | Unexpected error |
| 2 | Bad input, or an unknown or ambiguous name |
| 3 | No index available: no download, cache or bundle |
| 4 | Trial stopped early or incomplete |

## Error messages

Say what happened and what to do. Example: `Couldn't read ~/.claude/plugins/installed_plugins.json: unknown version 3. Update dudcheck, or report it at <issues link>.` Continue with the sources that could be read.
