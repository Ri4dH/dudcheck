# Product

## Problem

People install Claude Code plugins because they are popular. Popularity says nothing about whether a plugin helps, and every plugin can add tokens to each session.

The largest directly comparable study found ([skill-placebo](https://github.com/simonether/skill-placebo), Claude Opus 5.5, 15 tasks, 30 runs per arm), comparing 9 of the most-starred skills with **no skill**:

- None was shown to improve the pass rate or lower cost.
- Four cost measurably more, by about 10% to 16%.
- The other five were unclear. The study was too small to say.

Existing studies are scattered over small repos and blog posts, use different methods, and are too small to settle most questions. A user can't easily find them or tell which apply to their own model.

## Users

| User | Question | What dudcheck gives |
|---|---|---|
| Claude Code user | "Which of my plugins are worth keeping?" | One command, instant answer |
| Plugin author | "Can I show that mine works?" | Evidence page and badge |
| Team lead | "Should we standardise on this plugin?" | Sources, model and sample size |
| Tester or researcher | "Where do I publish my result?" | A shared format and an audience |

## What is new

Placebo-controlled and with/without testing tools **already exist**. Don't claim to be the first. As of 2026-12-24 we found no project that does both of these:

1. Matches the plugins you have installed against published evidence.
2. Statistically pools same-protocol runs from many contributors.

Repeat this search before launch.

| Project | Does | Missing, as far as we found |
|---|---|---|
| [skill-placebo](https://github.com/simonether/skill-placebo) | Rigorous placebo study of 9 skills | Lookup, outside runs |
| [HiveControlAgents/placebo](https://github.com/HiveControlAgents/placebo) | Local A/B runner, result files accepted by PR | Pooling, installed-plugin lookup |
| [saakshigupta2002/placebo](https://github.com/saakshigupta2002/placebo) | A/B runner; public trial registry on its roadmap | The registry isn't built |
| [UpliftBench](https://github.com/25Cloud/UpliftBench) | Placebo-corrected benchmark and leaderboard | Pools its own repeats, not other people's |
| [Skill Receipts](https://github.com/brandon-lai/skillreceipts) | Checks README claims | Its data is simulated so far |
| `claude plugin eval` | With/without test, built into Claude Code | Placebo, sharing, pooling |
| `/usage`, `/doctor` | Token use, unused plugins | Whether a plugin improves results |

Treat the first four as partners. Their results are our seed data, and their authors are the best first contributors.

## Scope

**Version 1 (lookup):** scan installed plugins, match, show verdicts, JSON output, static website, badges, evidence added by PR.

**Version 2 (trials):** run standard tasks, submit results, pool them. Built only if version 1 passes its gate in [build-plan.md](build-plan.md).

**Out of scope:** accounts, a hosted server, telemetry, ratings or opinions, security scanning of plugins, installing or removing plugins for the user, testing a user's own `CLAUDE.md`, agents other than Claude Code (later, if there is demand).

## Success measures

| Measure | Why |
|---|---|
| Share of a typical user's plugins that have any evidence | The product is empty without it |
| Outside contributors with merged PRs | Project health |
| Weekly npm downloads | Real use |
| Plugin authors who link to their evidence page | Trust from the people being judged |

Stars are welcome but aren't a goal. The Claude for Open Source terms don't mention them.

## Risks

| Risk | Response |
|---|---|
| People don't care. skill-placebo got 1 point on Hacker News. | Build the lookup first and stop at the gate if nobody uses it |
| Most plugins show "untested" | Seed the most-installed plugins first, and show coverage honestly |
| A competitor or Anthropic ships it | Stay an open data format that others can read and write |
| Plugin authors object | Published method, right of reply, fast corrections |
| Evidence goes stale as models and plugins change | Every verdict names its model and version; old evidence is flagged |
| Fake submissions | See [security.md](security.md) |
