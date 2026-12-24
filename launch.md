# Launch and community

## Making contribution easy

| Contribution | Size | Coding needed |
|---|---|---|
| Add a plugin entry | One JSON file | No |
| Add evidence from a published study | One JSON file plus a source link | No |
| Check someone else's import | A review | No |
| Add an importer for a new source | One script | Yes |
| Support another install location | One `DiscoverySource` plus a fixture | Yes |
| Add a task (version 2) | One folder | Yes |
| Run a trial (version 2) | One command | No |

Keep a list of untested popular plugins as starter issues. Reply to first PRs within two days where possible. Credit contributors on the plugin page.

## Launch message

> **Which of your Claude Code plugins actually help?**
> `npx dudcheck` checks the ones you have installed against published tests. In one study of 9 popular skills, none was shown to beat using no skill, and 4 cost more.

Always link the study and add that the other five were unclear, not useless. Don't say "9 out of 9 don't work". It isn't true, and it would cost us the trust the project depends on.

Order: seed-data authors, then authors of the listed plugins, then Show HN and the Claude communities. Check each community's rules on self-promotion first.

Prepare answers for the obvious objections:

- *"These tasks aren't like my work."* Correct. We say so on every page, and new tasks are welcome.
- *"You tested an old version."* We show the version. Send a newer result.
- *"Anthropic already has `plugin eval`."* It's good, and trials will use it. It doesn't collect or share results across users.

## Claude for Open Source (six months free)

From Anthropic's [terms](https://www.anthropic.com/claude-for-oss-terms) and [program page](https://claude.com/contact-sales/claude-for-oss), read on 2026-12-24. Read them again before applying.

**Every applicant needs:** a GitHub account at least two years old, public open source activity in the last 90 days, and work on a project with an OSI-approved license. Other eligibility rules cover age, location and links to Anthropic.

**Plus one of these routes:**

| Route | Fit for dudcheck |
|---|---|
| A repo with 20 or more outside contributors who had PRs merged in the last 12 months | **Main target** |
| 200,000 or more monthly downloads across package registries | Possible much later |
| 500 dependent repos, or 100 dependent packages | Unlikely: this is a command, not a library |
| 100 of your own PRs merged into public repos you don't own, in 12 months | Separate from this project |
| Listed maintainer of a recognized foundation or language project | No |
| OpenSSF criticality score of 0.4 or higher | Unlikely early |
| Discretionary: a project the ecosystem depends on | Possible if widely used |

Stars aren't mentioned.

**Protect the application.** Anthropic can disregard "trivial, duplicative, automated" activity and disqualify inflated metrics. So:

- Never pay for, trade or script contributions, stars or downloads.
- Don't split one change into several PRs.
- Don't rely on trial result files for the count. Aim for 20 people who added evidence, importers, tasks, fixes or reviews.

Meeting a route doesn't guarantee approval. The program is limited to 10,000 people, and Anthropic can close it at any time.

**Checklist:** MIT license in place, 20 qualifying contributors, activity in the last 90 days, a written explanation of up to 500 words, then apply through the program page.
