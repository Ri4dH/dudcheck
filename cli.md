# Command line

Run with `npx dudcheck`. No install, no account.

## `dudcheck` (same as `dudcheck scan`)

Finds installed plugins and skills, matches them locally and prints one row each, or one row per model when the verdict isn't for the user's own model.

The rows below use real seed evidence. The four plugins, the user's model and the layout are an example.

```
dudcheck: 4 plugins found, 3 with evidence for Claude Opus 5.5

  COSTS MORE  caveman       +14% cost, no proven gain in pass rate   30 runs
  UNCLEAR     ponytail       -1% cost, too few runs to tell          30 runs
  UNCLEAR     superpowers    +9% cost, too few runs to tell          30 runs
  UNTESTED    my-plugin     no evidence yet

  Tested with: Claude Opus 5.5, older plugin versions than yours (3)
  Details: dudcheck show caveman
```

Rules:

- Sort: `HURTS`, `COSTS MORE`, `MIXED`, `CONFLICTING`, `DUD`, `HELPS`, `UNCLEAR`, `UNTESTED`.
- The first line always says how many plugins have evidence.
- Always print the model. If the user's model isn't known, or only other models have evidence, print one row per model and name the model in each row.
- `CONFLICTING` means clear results disagree on the same exact model. Different verdicts on different models are separate rows.
- `runs` is per arm.
- Use words as well as colour. Respect `NO_COLOR`, and drop colour when output isn't a terminal.
- Never tell the user to uninstall something. Report the evidence.

| Flag | Default | Meaning |
|---|---|---|
| `--model <id>` | From Claude Code settings if set, else ask nothing and show one verdict per model | Show the verdict for this model if it has evidence |
| `--json` | off | Machine-readable output, no other text on stdout |
| `--offline` | off | Use the cached or bundled index only |
| `--path <dir>` | current directory | Project to check for project-level plugins |
| `--share` | off | Write a summary card as SVG. Only plugins with evidence appear on it |

## `dudcheck show <plugin>`

Every piece of evidence for one plugin: comparator, model, plugin commit, runs, tasks, cost change and pass-rate change with intervals, date, source link, author's reply if any.

`<plugin>` is an entry id, `owner/repo`, or a plugin name. An ambiguous name lists the choices and exits 2.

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
| 2 | Bad input or ambiguous name |
| 3 | No index available: offline with no cache or bundle |
| 4 | Trial stopped early or incomplete |

## Error messages

Say what happened and what to do. Example: `Couldn't read ~/.claude/plugins/installed_plugins.json: unknown version 3. Update dudcheck, or report it at <issues link>.` Continue with the sources that could be read.
