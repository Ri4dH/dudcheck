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

## Other imported sources

Each has its own importer in `scripts/`. All compare with no plugin.

- **skill-bench** ([Ajax-1/skill-bench](https://github.com/Ajax-1/skill-bench), MIT, commit `df1af9e`). Claude Code 2.1.304, `claude-haiku-5-5`, 36 tasks, 58 runs per arm. superpowers `COSTS MORE` (1.184 [1.078, 1.305]); caveman, ponytail and karpathy `UNCLEAR`. The README's "36 × 2" is wrong: 14 tasks had one run per arm. Not imported: the placebo comparisons (one text for all arms, not length-matched), the Sonnet 5.5 pilot (12 runs per arm, wrong cache-read price) and caveman-micro (not a plugin).
- **TokenBench** ([tokenbench-app/TokenBench](https://github.com/tokenbench-app/TokenBench), data CC BY 4.0, commit `e2b9225`). Claude Code 2.1.293, `claude-sonnet-5-5`, high effort, 71 tasks, 142 runs per arm. ponytail 5.3.2 `HELPS` (0.817 [0.782, 0.857], pass rate -3.5 points); caveman 4.0.1 `UNCLEAR` (1.077 [0.956, 1.231]). No pass-rate interval is published, so ponytail's verdict rests on cost alone. Three task sets count equally, so 3 long tasks decide a third of the result. All skills and slash commands were off, which is the files' condition. Who runs it isn't stated. graphify and rtk weren't tested as plugins.
- **TokenTrial** ([bishtashish708/tokentrial](https://github.com/bishtashish708/tokentrial), MIT, commit `3ae2286`). Claude Code 2.1.322, `claude-sonnet-5-5`, 18 tasks, 54 runs per arm. caveman 4.1.0 `COSTS MORE`: cost per solved task 1.225 [1.132, 1.322]. Plain cost per run gives 1.202. Skills and slash commands were off here too. We left out its Haiku 5.5 results, **which would have given `HELPS`** (4.0.1: 0.876 [0.784, 0.979]; 4.1.0: 0.891 [0.798, 0.997]). Claude Code updated itself during those runs, so they mix two versions. On the older one, part of the saving came from a background call that any start hook skips. Without it, both results are unclear (0.939 [0.849, 1.044] and 0.956 [0.863, 1.069]), and the study calls them inconclusive against its preferred control. headroom and rtk weren't tested as plugins.
- **gstack-evals, skill-pack head-to-head** ([garrytan/gstack-evals](https://github.com/garrytan/gstack-evals), MIT, commit `f593b55`). Claude Code 2.1.325, `claude-opus-5-5`, one run per task. superpowers, agent-skills and pstack, all `UNCLEAR`. Run by gstack's team, a competitor. We use its 100 ordinary tasks (99 scored in both arms) and describe its 60 security fixes in a note. It publishes no interval for cost, so only the pass rate can decide. Every pstack and agent-skills task began with a typed command, which is their condition. GSD, tstack and gstack weren't installed as plugins.
- **prompt-compresor-benchmark** ([tangero/prompt-compresor-benchmark](https://github.com/tangero/prompt-compresor-benchmark), no license found, commit `b88b9e8`). Claude Code 2.1.303, `claude-sonnet-5-5`, medium effort, 4 tasks, 12 runs per arm. context-mode (0.985), ponytail (0.801) and caveman (1.047), all `UNCLEAR`: four tasks are under our minimum, and no intervals are published. We use the study's main cost figure, which removes savings from text cached by earlier runs. As billed, the changes are +38.2%, -29.3% and +3.2%, and each file says so. Claude never used context-mode's own tools. RTK and Headroom aren't plugins there.
- **JetBrains, ponytail** ([post](https://blog.jetbrains.com/ai/2026/07/ponytail-skill-claude-tested/), no license found). Claude Code 2.1.201, `claude-sonnet-5`, medium effort, 80 tasks, one run per arm. Median cost per task was 10.3% lower, with no interval published. The plugin's rules were added to the prompt and the plugin wasn't installed, so it has its own entry without `pluginNames` and isn't counted as a plugin with evidence.

## Reviewed, not imported

All checked on 2026-12-24. Look again if the missing facts are published.

| Source | Covers | Why not |
|---|---|---|
| [UpliftBench](https://github.com/25Cloud/UpliftBench) (`a64e447`) | agent-skills, karpathy and others | It ran its own agent loop with GLM and DeepSeek models, not Claude Code. No interval or cost ratio against its no-skill arm |
| [HiveControlAgents/placebo](https://github.com/HiveControlAgents/placebo) (`7f70c37`) | caveman, superpowers | The model is given only as `sonnet`, and the plugin commits aren't recorded. The authors call the numbers test runs |
| [claudemd-ab](https://github.com/UnknownHacker1/claudemd-ab) (`5e0b01c`) | karpathy's `CLAUDE.md` | No exact model or Claude Code version, and no cost. The prompt told Claude to read the file. All 64 runs passed |
| JetBrains, [caveman](https://blog.jetbrains.com/ai/2026/07/speak-to-ai-agents-like-cavemen-tosave-tokens/) | caveman | No commit or version, and the saving per task only as "roughly" 10% |
| JetBrains, [rtk](https://blog.jetbrains.com/ai/2026/07/rtk-claude-code-token-savings/) | rtk | A command-line tool, not a plugin |
| [skillreceipts](https://github.com/brandon-lai/skillreceipts) (`315f18f`) | Several | Its README says the data is simulated |

These studies tested the tool behind a plugin, or another way to install it, and not the plugin itself. Importing them would need entries without `pluginNames`, so people with the plugin would still see `UNTESTED`:

| Tool | Studies | Tested as |
|---|---|---|
| headroom | [THOL](https://github.com/pi-infected/token-harness-optimizer-leaderboard), [trust-me-bro](https://github.com/malochapo/trust-me-bro), [Kontext](https://github.com/kontext-security/token-saving-bench), TokenTrial | An API proxy |
| lean-ctx | THOL, trust-me-bro | Its own installer |
| graphify | THOL, TokenBench, [tokenReductionTechniques](https://github.com/javaAndScriptDeveloper/tokenReductionTechniques) | Its own installer, or a skill and a hook |
| context7 | [since-cutoff-benchmark](https://github.com/MohammadHijjawi97/since-cutoff-benchmark) | A local MCP server and a rule. The plugin uses the hosted server |
| serena | tokenReductionTechniques | An MCP server set up by hand |
| gstack, GSD | gstack-evals | Their own installers |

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

**Ranking source:** [plugin-installs.json](https://github.com/anthropics/claude-plugins-official/blob/9810f8807302324cdd107829d8ab93d987f77fc9/stats/plugin-installs.json) from Anthropic's official marketplace, dated 2026-12-18, field `unique_installs`. These are all-time installs, not current use. It covers only that marketplace, so caveman, ponytail, context-mode, pstack and others aren't in it.

**Result on 2026-12-24: 11 plugins have evidence**, counting karpathy, where the study tested the repo's `CLAUDE.md`. The search went through the top 40. Only superpowers (2nd) and mattpocock-skills (27th) have a study of the plugin itself. We found none for frontend-design, code-review, skill-creator, code-simplifier, github or vercel that meets the import rules.
