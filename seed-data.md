# Seed data

Checked on 2026-12-24. Recheck every number against its source when importing it.

## Main source: skill-placebo

[simonether/skill-placebo](https://github.com/simonether/skill-placebo), MIT license, commit `caeb74c060f5c9523d101abc926b5a309f85d693`. Claude Code 2.1.282, `claude-opus-5-5`, 15 tasks, 30 runs per arm. Numbers are from `vs_baseline` in `results/main/claude-code.json`. Commits are in `skills.lock.json`.

**Against no skill**, with the verdicts our rules give:

| Skill | Repo | Commit | Cost ratio [95% CI] | Pass difference, points [95% CI] | Verdict |
|---|---|---|---|---|---|
| agent-skills | addyosmani/agent-skills | 2686b62 | 1.095 [1.018, 1.193] | -3.3 [-10.0, 0.0] | COSTS MORE |
| caveman | JuliusBrussee/caveman | 2fd153c | 1.140 [1.080, 1.214] | +3.3 [0.0, 10.0] | COSTS MORE |
| compound-engineering | EveryInc/compound-engineering-plugin | e80c5c4 | 1.162 [1.048, 1.302] | 0.0 [-10.0, 10.0] | COSTS MORE |
| planning-with-files | OthmanAdi/planning-with-files | 51c1caa | 1.152 [1.012, 1.355] | -6.7 [-20.0, 6.7] | COSTS MORE |
| i-have-adhd | ayghri/i-have-adhd | 839872f | 1.024 [0.913, 1.151] | 0.0 [-10.0, 10.0] | UNCLEAR |
| karpathy | multica-ai/andrej-karpathy-skills | 2c60614 | 1.105 [0.966, 1.226] | -3.3 [-13.3, 6.7] | UNCLEAR |
| mattpocock | mattpocock/skills | c55ee46 | 1.069 [0.970, 1.195] | -3.3 [-13.3, 6.7] | UNCLEAR |
| ponytail | DietrichGebert/ponytail | e3ba2aa | 0.989 [0.809, 1.126] | +3.3 [0.0, 10.0] | UNCLEAR |
| superpowers | obra/superpowers | 8ca22db | 1.092 [0.953, 1.250] | -3.3 [-10.0, 0.0] | UNCLEAR |

These intervals aren't adjusted for testing nine skills, so one of the closer calls could be chance. The study's authors treat the placebo comparison as their main result and this one as secondary. Say both on the study page.

Two of the nine weren't tested the way most people have them installed. The evidence files say so in `notes`:

- **karpathy** was the repo's `CLAUDE.md`, not the plugin. Its entry has no `pluginNames`, and `notTested` gives the reason, so people with the plugin see `UNTESTED`.
- **i-have-adhd** ran with its optional always-on flag. By default its rules load only when used. Both files have the condition "always-on mode only".

**Cache write prices.** The study priced cache writes at $5 per million tokens, the 5-minute rate, but ran on a Claude subscription, where Claude Code uses the 1-hour cache by default. The costs it recorded match the $8 rate in 444 of 450 runs. Recalculated from those costs, no ratio moves by more than 0.04 and no verdict of ours changes. Three of the study's own placebo verdicts are close enough to change: ponytail and agent-skills would no longer beat placebo, and i-have-adhd would. We keep the published numbers, and every file has a note.

**Against placebo**, their published verdicts: ponytail and agent-skills beat placebo on cost; planning-with-files did worse on pass rate (80% against 100%); the other six were no better. Import these as separate files with `comparator: "placebo"`.

## Other sources to review

Import only what has a clear method and a readable source.

| Source | What it covers | License | Notes |
|---|---|---|---|
| [skill-bench](https://github.com/Ajax-1/skill-bench) | caveman, ponytail, karpathy, superpowers and others; Haiku 5.5, 36 tasks | MIT | README in Chinese. Reports superpowers +18% cost [+8, +30] |
| [UpliftBench](https://github.com/25Cloud/UpliftBench) | agent-skills, karpathy and others | Apache-2.0 | Its headline uplift is against placebo, so use the baseline arm for `none` |
| [HiveControlAgents/placebo](https://github.com/HiveControlAgents/placebo) | caveman, superpowers | MIT | About 20 to 24 runs per arm. Confirm what its control arm is |
| [claudemd-ab](https://github.com/UnknownHacker1/claudemd-ab) | karpathy, 64 runs | None found | Cite the numbers and link. Don't copy files. The file was read, not loaded normally |
| JetBrains: [ponytail](https://blog.jetbrains.com/ai/2026/07/ponytail-skill-claude-tested/), [caveman](https://blog.jetbrains.com/ai/2026/07/speak-to-ai-agents-like-cavemen-tosave-tokens/) | Sonnet 5, 80 and 86 tasks | Blog posts | Known only through skill-placebo's summary: about 10% cheaper each, with the skill forced on. Read the originals |

A quick look at these suggests real disagreement between models, so expect different verdicts per model. `CONFLICTING` is only for clear results that disagree on the same exact model.

## Import rules

- Prefer raw result files at a fixed commit over README tables.
- Write one importer script per source in `scripts/`, so the import can be repeated.
- If a source has no commit, such as a blog post, set `sourceCommit` to `null` and record `retrievedAt` and an `archiveUrl`.
- If no license was found, set `license` to `null`. That means we cite the numbers and link to the source, and copy no files from it.
- Keep the license notice for copied MIT or Apache data in `data/evidence/NOTICE.md`.
- Tell each author before launch, thank them publicly, and invite them to submit their own data.
- Leave out anything you can't trace to a source.

## Coverage goal for launch

Rank plugins by install count, using a public source, and look for evidence in that order. If fewer than 15 plugins have evidence, delay the launch or present it as an early preview.
