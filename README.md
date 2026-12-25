# dudcheck: build specification

> **Is your Claude Code plugin a dud?**

dudcheck is an open source command-line tool plus a public evidence database. It reads the Claude Code plugins and skills you have installed and shows whether each one has been shown to help, hurt or do nothing. Where evidence is missing, it can run a small standard test and submit the result, which is pooled with everyone else's.

This folder is the full specification, written for the person or coding agent that will build it. Status: milestones 1 to 7 of [build-plan.md](build-plan.md) are built, except that fewer than the 15 plugins planned for milestone 6 have evidence so far: see [seed-data.md](seed-data.md). The command works, but isn't on npm yet. Until the website is online, the download fails and the command uses the evidence it came with.

**Want to help?** [CONTRIBUTING.md](CONTRIBUTING.md) shows how to add evidence without writing code.

## Read in this order

| File | Contents |
|---|---|
| [product.md](product.md) | Problem, users, scope, competitors, risks, success measures |
| [cli.md](cli.md) | Commands, flags, output, exit codes |
| [architecture.md](architecture.md) | Stack, repo layout, modules, data flow, interfaces |
| [data-format.md](data-format.md) | JSON files for plugins, evidence, trials and the built index |
| [methodology.md](methodology.md) | Verdict rules, statistics, pooling, limits on claims |
| [trials.md](trials.md) | The trial runner, tasks, and technical checks to do first |
| [security.md](security.md) | Privacy, untrusted plugins, fake results, account terms |
| [seed-data.md](seed-data.md) | Verified starting evidence, sources and licenses |
| [build-plan.md](build-plan.md) | Milestones with acceptance checks and go/no-go gates |
| [launch.md](launch.md) | Contributors, launch, Claude for Open Source application |

If two files disagree: `data-format.md` wins for names and shapes, `methodology.md` wins for verdicts, and `security.md` wins over everything.

## Rules that must not be broken

1. **The headline compares the plugin with no plugin.** Users want to know "should I keep this installed?". A placebo comparison answers a different question and is always labelled separately.
2. **"No evidence of an effect" is never shown as "no effect".** `UNCLEAR` and `DUD` are different verdicts.
3. **Every verdict links to its source** and shows the model, plugin version, number of runs and date.
4. **The lookup sends nothing about the user.** It downloads the whole index and matches locally.
5. **Nothing runs or spends tokens without an explicit yes**, after the estimated cost is shown.
6. **dudcheck never reads, stores or forwards Claude credentials.**
7. **Results are published whatever they show**, including unflattering ones for popular plugins or for us.

## Glossary

| Term | Meaning |
|---|---|
| **Plugin** | A Claude Code plugin, or a standalone skill. Both are one entry in the database. |
| **Evidence** | One comparison from one study: a plugin version, a model, a comparator and the measured difference. |
| **Comparator** | What the plugin was compared with: `none` (no plugin) or `placebo` (neutral text of the same length). |
| **Arm** | One side of a comparison. |
| **Task** | A fixed coding exercise with an automatic check. |
| **Run** | One arm attempting one task once. |
| **Block** | One run of every arm on the same task, on the same machine, with the same model. |
| **Trial** | One or more blocks submitted by one contributor. |
| **Index** | The single JSON file built from all evidence, which the command downloads. |

## Name

`dudcheck` was free on npm, PyPI and as a GitHub account name on 2026-12-24, and GitHub search found no repository using it. Reserve all of them before announcing anything. No trademark search was done.
