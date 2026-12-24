# Trials (version 2)

Don't build this until version 1 passes its gate in [build-plan.md](build-plan.md).

## Approach

Wrap Anthropic's own `claude plugin eval`. It already gives each run a temporary home, working folder and configuration, and runs it as a `claude -p` child process, using the user's normal sign-in ([docs](https://code.claude.com/docs/en/plugin-evals.md)). dudcheck adds standard tasks, matched arms, a common result format and pooling.

## What the documentation says that shapes the design

| Fact | Consequence |
|---|---|
| Personal settings, `CLAUDE.md` and other plugins don't load | Arms are clean, but we can't test `CLAUDE.md` files or combinations of plugins |
| There are no custom-code graders | Hidden tests can't be a grader. Check the finished workspace ourselves (check 2 below) |
| `files` lists only files Claude created, not modified ones | Don't rely on it for bug-fix tasks |
| `costUsd` is documented for the whole document | Per-arm cost needs separate single-arm runs, or an undocumented field (check 1) |
| `llm` graders call a judge model | Never use them. They add cost and noise |
| Plugin hooks and MCP servers run outside the sandbox | They run as the user, and could alter graded files. See [security.md](security.md) |
| `Write`, `Edit` and `Bash` must be granted with `--allow-tools` | Same grants in every arm |
| A `scaffold_script` runs as the user, outside the sandbox, only with `--scaffold` | Only use scripts from our own reviewed `tasks/` folder |
| `--max-cost-usd` is checked before each run starts | Spending can pass the limit by one run |

## Technical checks before writing the runner

Each is a small experiment. Record the answer in this file.

1. **Cost per run.** Does `aggregate-result.json` give cost per arm or per run? If not, run each arm separately with `--ablation none` and one run, so the document's `costUsd` is that run's cost.
2. **Our own checker.** Does `--keep-temp` leave the finished workspace where dudcheck can run a hidden test? This decides whether real coding tasks are possible.
3. **Outside plugins.** Can our cases be used with someone else's plugin, through `--eval-dir` on a temporary copy or the case's `plugins` field, without changing how the plugin loads?
4. **Empty arm.** Does a plugin with no content behave the same as no plugin? If each arm is run separately, the `none` arm needs a plugin folder to run from.
5. **Repeatability.** Run `none` against `none` for 30 blocks. The result must show no difference. If it does, stop and find out why.

If checks 1 to 3 fail, the fallback is calling `claude -p` directly in our own temporary folders. That means building isolation ourselves, so estimate it again before continuing.

## Arms

| Arm | Contents | Default |
|---|---|---|
| `none` | Empty plugin | Yes |
| `plugin` | The plugin at a fixed commit, installed as its author documents | Yes |
| `placebo` | Neutral text of about the same token count, loaded the same way | With `--placebo` |

Never force a plugin to activate in a way normal users wouldn't. If it stays idle in normal use, that is part of the result.

## Tasks

One folder per task:

```
tasks/<task-id>/
  task.json       id, title, language, time and turn limits, author, license
  prompt.md       what Claude is asked, in plain user language
  workspace/      starting files
  check/          hidden test, never copied into the run
  solution/       a known good answer, used to prove the check works
```

Rules for accepting a task:

- Original work or a compatible license, and no network access needed.
- Finishes in under 5 minutes, and runs on an 8 GB laptop without Docker.
- The check fails on the starting files, passes on the solution, and gives the same answer 10 times in a row.
- Without any plugin, Claude passes it between 20% and 90% of the time over at least 10 runs. Exception: up to a quarter of tasks may be easier, to measure cost.
- Any correct solution passes, not only ours.
- The prompt doesn't favour one kind of plugin.

Start with 12 tasks: a mix of bug fixes, small features and refactors in TypeScript and Python. Tasks are public, so later models may have seen them. Give them versions and retire them when pass rates jump.

## Running a trial

1. Resolve the plugin to a commit and download it to a temporary folder.
2. Choose the tasks with the fewest blocks for this plugin, commit and model.
3. Show the plan, the cost and the warning that plugin code will run. Ask.
4. For each task, run the arms in random order with an explicit model id.
5. Run the hidden check on each finished workspace. Do this outside Claude, with a time limit.
6. Save after each run, so an interrupted trial isn't lost.
7. Write the trial file, including failures. Show a summary, but no verdict: one trial can't support one.
8. Offer `dudcheck submit`.

Submit trials whatever the result. Say this before the run, because people who only send interesting results would bias the pool.
