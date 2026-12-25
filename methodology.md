# Methodology

## Two questions, kept apart

| Question | Comparison | Use |
|---|---|---|
| Should I keep this installed? | Plugin vs **no plugin** | The verdict |
| Is it the content, or just having extra text? | Plugin vs **placebo** | Shown only in `dudcheck show` and on the plugin's page on the website |

They can disagree. In the seed study, ponytail was 12% cheaper than its placebo but only 1% cheaper than no skill, with an interval from 19% cheaper to 13% dearer. Reporting "12% cheaper" to a user would be misleading.

## Verdict for one piece of evidence

Inputs: the 95% interval for the cost ratio and the 95% interval for the pass-rate difference, both against `none`.

- **Better:** pass interval entirely above 0.
- **Worse:** pass interval entirely below 0.
- **Cheaper:** cost interval entirely below 1.
- **Dearer:** cost interval entirely above 1.

An interval that touches the boundary doesn't count. Apply the first rule that matches:

| # | Condition | Verdict |
|---|---|---|
| 1 | No evidence against `none` | `UNTESTED` |
| 2 | Under 5 tasks or 20 runs per arm, or both intervals missing | `UNCLEAR` |
| 3 | Better and dearer, or worse and cheaper | `MIXED` |
| 4 | Worse | `HURTS` |
| 5 | Better or cheaper | `HELPS` |
| 6 | Dearer | `COSTS MORE` |
| 7 | Cost interval inside 0.90 to 1.10 **and** pass interval inside -5 to +5 points | `DUD` |
| 8 | Anything else | `UNCLEAR` |

`DUD` is a positive finding that any effect is small. It needs tight intervals, so it will be rare at first. None of the seed evidence qualifies. The margins and minimums are our judgement; changing them needs a public PR and a changelog entry.

Rules 5 and 6 can fire when pass rate wasn't measured. The text must then say "pass rate not measured". They can also fire when a study gives the pass rates but no interval. The text must then show the difference and say that no interval was published.

## Several pieces of evidence

1. Judge each exact model separately. Never combine different models into one verdict, even within a family (for example Opus).
2. If the user's exact model has evidence, show only that model's verdict.
3. If only other models have evidence, show one verdict per model, each labelled with its model. List the same family first.
4. If the user's model isn't known, show one verdict per model, labelled the same way.
5. Within one model, ignore `UNCLEAR` results if a clearer one exists.
6. If clear results for the same exact model disagree, show `CONFLICTING` and list them. Different verdicts on different models aren't a conflict.
   Two `MIXED` results disagree when they are opposite: one better but dearer, the other worse but cheaper. In the same direction they agree. The text gives the direction of each `MIXED` result.
7. Never average different published studies. Their tasks, models, effort levels and activation differ.

Results do change with the model and setup. JetBrains measured ponytail at about 10% cheaper on Sonnet 5 with the plugin's rules added to every prompt, while skill-placebo couldn't detect a saving on Opus 5.5 with it installed normally.

## Conditions

Some results only apply to part of a plugin's users, for example because the study switched on an optional mode. The evidence then has a `condition`. It doesn't change the verdict, but **every place that shows the verdict must show the condition next to it**: the terminal, `--json`, the website, badges and shared cards. If several pieces of evidence decide a verdict, show each different condition once.

## Pooling trials (version 2)

Only pool trials with the same protocol version, task hash, exact model id and plugin commit.

- **Unit:** a block. Each block compares arms on one task, so differences between machines and days largely cancel.
- **Pass difference:** average within each task, then across tasks with equal weight.
- **Cost ratio:** mean of per-task mean cost with the plugin, divided by the same without it.
- **Interval:** bootstrap that resamples tasks, then contributors within a task, then blocks. Fixed seed, 10,000 samples. Contributors are resampled because one person's runs aren't independent.
- **Repeated looks:** checking after every submission inflates false findings. Publish a verdict only when the smaller arm first reaches 30, 60, 120, 240 and 480 runs, and use 99% intervals. Between checkpoints show the count only. This is a simple safeguard, not an exact correction. Simulate its false-positive rate before launch, and tighten it if it exceeds 5%.

| Status | Pass rate | Cost |
|---|---|---|
| `ok` | As graded | Counted |
| `timeout`, `turn-limit` | Fail | Counted |
| `api-error`, `cost-limit` | Drop the whole block, and report how many were dropped | Dropped |

Dropping the whole block keeps arms balanced. If more blocks are dropped because of one arm than the other, flag the result.

## How many runs are needed

Interval width shrinks with the square root of the number of runs. The seed study had 30 runs per arm and pass-rate intervals of about ±10 points. Reaching ±3 needs about (10/3)² = 11 times as many, or roughly **330 runs per arm for each plugin and model**. At two blocks per trial that is about 170 trials.

What follows from this:

- Concentrate on a few plugins and one or two models. Don't spread runs thinly.
- Cost differences are usually easier to detect than pass-rate differences.
- Use tasks that Claude passes sometimes. A task passed 100% or 0% of the time in both arms says nothing about pass rate.

## What we may and may not say

| Allowed | Not allowed |
|---|---|
| "Cost 14% more than no plugin on these 15 tasks with Opus 5.5" | "Caveman wastes your money" |
| "Too few runs to tell" | "Doesn't work" |
| "No proven gain in pass rate" | "No gain" |

Always state the limits: short standard tasks, not long sessions on your own code. Plugins for planning, safety, style or a niche domain may help in ways these tasks don't measure. When that applies, add it to the entry's `notes`.

With many plugins tested at 95%, some verdicts will be wrong by chance. Say so on the methodology page.
