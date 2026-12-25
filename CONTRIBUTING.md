# Contributing to dudcheck

Thank you for helping. The most useful thing you can add is **evidence**: the result of a published study that tested a Claude Code plugin. You don't need to write code. You fill in one or two small text files and give a link to the source.

| I want to | Go to |
|---|---|
| Add evidence from a study | [Add evidence](#add-evidence) |
| Point to a study, but not write the file | [Open an issue](https://github.com/Ri4dH/dudcheck/issues/new/choose) |
| Check numbers someone else added | [Check an import](#check-someone-elses-import) |
| Report a wrong verdict or number | [Report a mistake](#report-a-wrong-verdict-or-number) |
| Reply to a result about my plugin | [Reply as the author](#reply-as-a-plugins-author) |
| Write code | [Code](#code) |

Please read [What not to submit](#what-not-to-submit) and [Privacy](#privacy) first. They are short.

## Add evidence

One evidence file holds one comparison: one plugin, one study, one model, and one thing the plugin was compared with. If a study tested two models, that is two files.

### 1. Check that the study can be used

You need a "yes" to all of these:

- Can anyone open the source and see the numbers?
- Was the plugin or skill tested in Claude Code? Other agents are out of scope for now.
- Does it say the exact model, the Claude Code version, the number of tasks and the number of runs?
- Can you find the exact version of the plugin that was tested, as a commit? [Step 4](#4-find-the-tested-commit-and-the-plugins-name) shows how.
- Did it measure cost in money, or the share of runs that passed, or both?
- Was the plugin compared with a control that we accept? See the next table.

| The plugin was compared with | `comparator` |
|---|---|
| The same setup without the plugin | `none` |
| The same setup with neutral text of the same length instead | `placebo` |
| Anything else, such as another plugin, an older version, another model, or a short instruction like "be brief" | Can't be added |

If a study has both controls, make two files. Never mix them. If it also compared the plugin with something we don't accept, add the comparisons we accept and skip the others. Only `none` leads to a verdict, because it answers "should I keep this installed?". See [methodology.md](methodology.md).

If any answer is "no" or "I'm not sure", don't guess. [Open an "Add or suggest evidence" issue](https://github.com/Ri4dH/dudcheck/issues/new/choose) with the link instead. That helps too.

### 2. Set up

You need a [GitHub account](https://github.com/signup), [Git](https://git-scm.com/downloads) and [Node.js](https://nodejs.org/en/download) 22 or newer. Check them in a terminal:

```sh
git --version
node --version
```

1. Open [the dudcheck repo](https://github.com/Ri4dH/dudcheck) and choose **Fork**. This makes your own copy.
2. Run these commands one at a time. Replace `YOUR-NAME` with your GitHub name, and `add-example-plugin` with a short name for your change.

```sh
git clone https://github.com/YOUR-NAME/dudcheck.git
cd dudcheck
npm ci
git switch -c add-example-plugin
```

Now run the check once, before you change anything:

```sh
npm run validate-data
```

It should end with a line like `data/ is valid: 10 plugins, 23 pieces of evidence.` The counts grow over time, so yours can be higher.

**No terminal?** You can do it all on GitHub. In your fork, choose **Add file**, then **Create new file**. Type the full path as the name; each `/` makes a folder. Save to a new branch. The checks then run on your pull request, once a maintainer allows them to start.

### 3. Create the files

The plugin's id is `owner--repo`, in lower case. The plugin at `github.com/Example-Owner/example-plugin` has the id `example-owner--example-plugin`. If the repo holds several plugins, add the plugin's name: `example-owner--example-plugin--tool-name`.

| File | Where |
|---|---|
| Plugin entry | `data/plugins/<plugin id>.json` |
| Evidence | `data/evidence/<plugin id>/<study id>--<model>--<comparator>.json` |

Look in `data/plugins/` first. **If your plugin already has an entry, don't make a second one.** Add only the evidence file, in the folder that exists. If the entry has `notTested`, or its details don't fit your study, say so in your pull request and leave the entry as it is.

Everything in the two examples below is made up. Copy the layout, then replace **every** value. Never submit the example's numbers.

`data/plugins/example-owner--example-plugin.json`

```json
{
  "schemaVersion": 1,
  "id": "example-owner--example-plugin",
  "name": "example-plugin",
  "repo": "example-owner/example-plugin",
  "pluginNames": ["example-plugin"],
  "contentHashes": [],
  "homepage": "https://github.com/Example-Owner/example-plugin",
  "authorReply": null
}
```

`data/evidence/example-owner--example-plugin/example-study-v1--claude-opus-5-5--none.json`

```json
{
  "schemaVersion": 1,
  "pluginId": "example-owner--example-plugin",
  "study": {
    "id": "example-study-v1",
    "title": "Example study",
    "url": "https://github.com/example-tester/example-study",
    "sourceFile": "results/summary.json",
    "sourceCommit": "1111111111111111111111111111111111111111",
    "license": "MIT",
    "date": "2026-11-20",
    "relationship": "independent"
  },
  "subject": {
    "commit": "2222222222222222222222222222222222222222",
    "version": "1.4.0"
  },
  "setup": {
    "agent": "claude-code",
    "agentVersion": "2.1.282",
    "model": "claude-opus-5-5",
    "effort": "medium",
    "activation": "installed-as-documented"
  },
  "comparator": "none",
  "sample": { "tasks": 20, "runsPlugin": 40, "runsComparator": 40 },
  "cost": { "ratio": 1.083, "ci95": [1.021, 1.152] },
  "pass": { "plugin": 0.85, "comparator": 0.825, "diffPp": 2.5, "ciPp95": [-7.5, 12.5] },
  "notes": ["Costs are estimates from token counts at list prices, not billed amounts."]
}
```

Notes on JSON: put text in straight double quotes. Numbers have no quotes, no `%` and no `+`. Put a comma between items, but not after the last one. Comments aren't allowed. `null` means "not known" and has no quotes.

For real files, look at [ponytail's entry](data/plugins/dietrichgebert--ponytail.json) and [its evidence](data/evidence/dietrichgebert--ponytail/skill-placebo-v0.1.1--claude-opus-5-5--none.json).

### 4. Find the tested commit and the plugin's name

A commit is a 40-character code for one exact version of a repo. Short forms like `e3ba2aa` don't pass.

1. Search the study for the plugin's commit. Good places are a lock file, the method section and the raw results.
2. If you have a short commit, open `https://github.com/OWNER/REPO/commit/SHORT-COMMIT`. The full one is on that page and in the address of its **Browse files** link.
3. If the study gives only a version, such as 1.4.0, look for that version under **Tags** in the plugin's repo. The tag's commit is the one you want.
4. If you have only a date, or nothing, stop and suggest the study in an issue. Don't use the newest commit or the nearest date.

Then open the plugin's manifest at that commit:

```text
https://github.com/OWNER/REPO/blob/FULL-COMMIT/.claude-plugin/plugin.json
```

Copy its `name` into `pluginNames`, and its `version` into `subject.version`.

- **The page doesn't exist?** Open `.claude-plugin/marketplace.json` at the same commit. It lists the repo's plugins and, as `source`, the folder of each. Look for `.claude-plugin/plugin.json` in the folder of the plugin that was tested.
- **No manifest anywhere, or the study tested something else in the repo** (such as its `CLAUDE.md`)? Use `"pluginNames": []`. Then nobody gets a verdict for a plugin that wasn't tested. If the repo does have a plugin, also add `notTested`, as in [this entry](data/plugins/multica-ai--andrej-karpathy-skills.json). The rules are in [data-format.md](data-format.md).

You need the source's commit too. On GitHub, open the file with the numbers and press `y`. The address changes to show the full commit.

### 5. Fill in the plugin entry

| Field | Where to find it | If it's missing |
|---|---|---|
| `schemaVersion` | Always `1` | Never missing |
| `id` | The plugin id from step 3. The filename must be the same | Never missing |
| `name` | The `name` in the manifest | Use the name in the plugin's README |
| `repo` | `owner/repo` from the plugin's address, in lower case | Leave the study out |
| `pluginNames` | The `name` in the manifest, at the tested commit | `[]`. Never guess |
| `contentHashes` | Only if one single `SKILL.md` was tested: see below | `[]`, which is the usual value |
| `homepage` | The plugin's GitHub address, starting with `https://`, with its usual capitals | Leave the study out |
| `authorReply` | Always `null` in a new entry. Replies come from [authors](#reply-as-a-plugins-author) | `null` |
| `notTested` | Only if the study tested something else in the plugin's repo. See step 4 | Leave the whole field out |

If exactly one `SKILL.md` was tested, with no hooks or commands, `contentHashes` lets dudcheck recognise people's copies of it. Put the file's raw address at the tested commit into this command:

```sh
node -e "fetch(process.argv[1]).then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status)).then(b => console.log('sha256:' + require('crypto').createHash('sha256').update(Buffer.from(b)).digest('hex')))" https://raw.githubusercontent.com/OWNER/REPO/FULL-COMMIT/PATH/SKILL.md
```

Not sure? Leave `[]` and say so in the pull request.

### 6. Fill in the evidence file

**Never estimate a value.** If a study doesn't give it, use the last column. "Leave the study out" means: don't make this file, and suggest the study in an issue.

| Field | Where to find it | If it's missing |
|---|---|---|
| `schemaVersion` | Always `1` | Never missing |
| `pluginId` | The `id` in the plugin entry, and the name of the folder | Never missing |
| `study.id` | If the study is already in `data/evidence/`, use the same id. Otherwise make a short one from its name and version, such as `skill-placebo-v0.1.1`. Only `a-z`, `0-9`, `.`, `_` and `-` | You choose it |
| `study.title` | The name the study gives itself, or else its repo name | Use the heading of the page |
| `study.url` | The study's repo or web page. It must start with `https://` | Leave the study out |
| `study.sourceFile` | The path in the study's repo of the file you took the numbers from. Prefer raw results to a README. If other facts came from other files, name those in your pull request | `null` for a web page |
| `study.sourceCommit` | The full commit of that file. See step 4 | `null` for a web page. Then the next two are required |
| `study.retrievedAt` | The day you read the source, as `YYYY-MM-DD` | Leave the field out if there is a `sourceCommit` |
| `study.archiveUrl` | An archived copy. See [Web pages](#web-pages) | Leave the field out if there is a `sourceCommit` |
| `study.license` | The study's `LICENSE` file or README, as a short name such as `MIT` or `Apache-2.0` | `null`. See [step 7](#7-check-the-sources-license) |
| `study.date` | The day the tests ended, as `YYYY-MM-DD`. Otherwise the day the results were published | Leave the study out |
| `study.relationship` | Who ran the study? `plugin-author` if they made the plugin, `competitor` if they make a rival to it, else `independent` | If you can't tell, ask in the pull request |
| `subject.commit` | The full commit of the tested plugin. See step 4 | Leave the study out |
| `subject.version` | `version` in the plugin's manifest at that commit | `null` |
| `setup.agent` | `claude-code` | Leave the study out |
| `setup.agentVersion` | The Claude Code version, in the method section or raw results | Leave the study out |
| `setup.model` | The exact model id, such as `claude-opus-5-5`. If the study gives a full name, such as "Claude Opus 5.5", find its id in [Anthropic's list](https://platform.claude.com/docs/en/about-claude/models/overview) | Leave the study out. "Opus" alone isn't enough |
| `setup.effort` | The effort level, such as `medium`, if the study states it | `null`. If the study says only "default", also use `null`, and say so in `notes` |
| `setup.activation` | How the plugin was switched on. See [below](#activation) | Leave the study out |
| `comparator` | `none` or `placebo`. See step 1 | Leave the study out |
| `condition` | What limits who the result applies to. See [below](#condition-and-notes) | Leave the field out if nothing does |
| `sample.tasks` | How many different tasks there were | Leave the study out |
| `sample.runsPlugin` | All runs with the plugin, over all tasks. 20 tasks run twice each is 40 | Leave the study out |
| `sample.runsComparator` | All runs of the control, counted the same way | Leave the study out |
| `cost` | The cost in money. Token counts aren't a cost | `null` for the whole field |
| `cost.ratio` | Cost with the plugin divided by cost with the control. Below 1 is cheaper | Use `null` for all of `cost` |
| `cost.ci95` | The 95% interval of that ratio, as `[low, high]` | `null` |
| `pass` | How often the runs passed | `null` for the whole field |
| `pass.plugin` | Pass rate with the plugin, from 0 to 1. 85% is `0.85` | Use `null` for all of `pass` |
| `pass.comparator` | Pass rate of the control, from 0 to 1 | Use `null` for all of `pass` |
| `pass.diffPp` | Plugin minus control, in percentage points: 85% against 82.5% is `2.5` | Subtract the two exact rates, then round |
| `pass.ciPp95` | The 95% interval of that difference, in points, as `[low, high]` | `null` |
| `notes` | Limits a reader should know. See [below](#condition-and-notes) | `[]` |

If both `cost` and `pass` would be `null`, there is nothing to add.

#### Numbers

You may **convert** a number the study gives. You may not **estimate** one it doesn't.

- "14% more expensive" is a ratio of `1.14`. "10% cheaper" is `0.9`. An interval of "+8% to +30%" is `[1.08, 1.3]`.
- $0.24 a run with the plugin and $0.20 without is a ratio of 0.24 / 0.20 = `1.2`.
- 34 passes in 40 runs is a rate of `0.85`.
- If the study subtracts the other way round, swap the signs and the ends: `[-3, 8]` becomes `[-8, 3]`.
- Don't work out an interval from a p-value, a standard deviation or a chart. Don't use a 90% or 99% interval as a 95% one. Use `null`.

If you converted anything, show the sum in your pull request, so that the reviewer can repeat it.

**Rounding:** at most 3 decimals for `cost` and for the two pass rates, and at most 1 for `diffPp` and `ciPp95`. Round once, at the end. Look out for the limits our rules use: 0.9, 1 and 1.1 for cost, and -5, 0 and 5 for points. If rounding moves an end of an interval onto or across one, as when 1.0004 becomes 1, stop and ask in an issue. `validate-data` can't see this, because it only has your rounded number.

#### Activation

| Value | Use it when |
|---|---|
| `installed-as-documented` | The plugin was installed the way its README says, and loaded as it would for a normal user |
| `forced` | The study made the plugin apply, for example by pasting its text into the prompt or telling Claude to use it |

#### Condition and notes

Use `condition` if the result applies only to some of the plugin's users, for example `"always-on mode only"`. It has at most 100 characters and is shown next to the verdict. Put it on its own line after `comparator`:

```json
"condition": "always-on mode only",
```

Use `notes` for other limits. Write short, neutral sentences in your own words, at most 1,000 characters each. Useful ones to include:

- What the study itself says about its limits.
- Whether this was a secondary comparison and not the study's main one.
- Setup steps in the plugin's README that the study skipped.
- If the plugin is for planning, safety, style or a niche field: that these tasks may not measure how it helps. If you aren't sure, add the note.

#### Web pages

A blog post has no commit, so readers need another way to see what you saw:

1. Save a copy with the [Wayback Machine](https://web.archive.org/save). Open the copy and check that it shows the numbers.
2. Change `study` like this. The values are made up.

```json
"study": {
  "id": "example-blog-2026-11",
  "title": "We tested example-plugin",
  "url": "https://blog.example.com/example-plugin",
  "sourceFile": null,
  "sourceCommit": null,
  "license": null,
  "date": "2026-11-20",
  "relationship": "independent",
  "retrievedAt": "2026-12-20",
  "archiveUrl": "https://web.archive.org/web/20261220120000/https://blog.example.com/example-plugin"
}
```

You still need the plugin's commit, the model and the run counts. Many blog posts don't give them. If the page can't be archived, suggest it in an issue.

### 7. Check the source's license

| The source has | What to do |
|---|---|
| No license, as with most blog posts | Set `license` to `null`. Give the numbers and the link. Don't copy its files or text |
| MIT or Apache-2.0 | Add it to [data/evidence/NOTICE.md](data/evidence/NOTICE.md), unless the same source and commit is there already |
| Any other license | Ask in an issue first |

To add a source to `NOTICE.md`, follow the entry that is there. Give the link and commit, what you took and from which files, what came from somewhere else (such as the plugin's own manifest), and what you changed. Then copy the full text of the source's own `LICENSE` file, with its copyright line. If an Apache-2.0 source has a `NOTICE` file, copy that text too.

### 8. Run the check

```sh
npm run validate-data
```

If all is well, the last line starts with `data/ is valid`, and the counts have gone up by what you added. If not, each line names a file, a field and a problem. Fix the first one and run it again. One mistake can cause several lines.

| Message | What to do |
|---|---|
| `isn't valid JSON: ...` | Look near the place it names for a missing or extra comma, a curly quote or a comment |
| `must be named "..."` | Rename the file to the name shown, or correct the field that is wrong |
| `is in the folder "...", but its pluginId is "..."` | Make the folder name and `pluginId` the same |
| `its plugin has no file: ... doesn't exist` | Add the plugin entry, or correct `pluginId` |
| `must be a full 40-character commit` | You have a short commit. See step 4 |
| `is required when sourceCommit is null` | Add `retrievedAt` and `archiveUrl`. See [Web pages](#web-pages) |
| `must be owner/repo in lower case` | Write `repo` in lower case |
| `must be owner--repo or owner--repo--plugin` | Make `id` match `repo` |
| `only a-z, 0-9, '.', '_' and '-' are allowed` | Remove spaces and capitals from the id or model |
| `cost.ci95: must contain ratio` or `pass.ciPp95: must contain diffPp` | You may have mixed up two rows, or percent and ratio |
| `interval must be ordered low to high` | Swap the two numbers. `-10` is lower than `-3` |
| `must equal plugin minus comparator, in percentage points` | Check the sign, and that the rates go from 0 to 1. If the study's own numbers don't agree, ask in an issue |
| `has more than 3 decimals` or `has more than 1 decimal` | Round it. See [Numbers](#numbers) |
| `Unrecognized key: "..."` | Check the spelling. Our own field names only |
| `Invalid input: expected ..., received undefined` | A field is missing. Add it, with `null` if the table says so |
| `Invalid input: expected number, received string` | Remove the quotes around the number |
| `is also claimed by data/...` | Another entry has this plugin already. Use that one |

Passing means the file is well formed. It doesn't mean the numbers are right, so compare each one with the source once more. This check is enough for a change in `data/`. The full check, with the tests, runs on your pull request.

### 9. Send it

See what you changed. Only your own files should be listed. Git shows a new folder by its name only, not the files in it:

```sh
git status
```

Then save and upload them. Use your own names:

```sh
git add data
git commit -m "Add example-study evidence for example-plugin"
git push -u origin add-example-plugin
```

Open your fork on GitHub and choose **Compare & pull request**. Check that it goes to `Ri4dH/dudcheck`, branch `main`. Fill in [the form](.github/pull_request_template.md) that appears. Have these ready: a link that opens the source at the right file and commit, where in it the numbers are, the sum for each number you converted, whether you have a stake in the plugin or the study, and anything you weren't sure about.

Next, a second person compares your numbers with the source. They may ask questions. To change something, edit the file, run the check, and repeat the three commands above, with a new message. The pull request updates itself.

Results are welcome whatever they show, including unflattering ones for a popular plugin.

## Check someone else's import

Every data pull request needs a second person to compare its numbers with the source. You can do this without setting anything up.

1. Pick an open [pull request](https://github.com/Ri4dH/dudcheck/pulls) that adds evidence. It can't be your own.
2. Open the source yourself, at the commit in the file. Don't rely on numbers quoted in the pull request.
3. Compare every number, the signs, the control, the model, the plugin's commit and the run counts. Check `activation`, `relationship` and `condition` as well.
4. Repeat any conversion.
5. Write a review that says what you checked and what you couldn't. "Compared all values with `results/summary.json`; couldn't find the effort level" is a very good review.

## Report a wrong verdict or number

Open a ["Wrong verdict or number" issue](https://github.com/Ri4dH/dudcheck/issues/new/choose). Link to the source and say what it shows. You can also send a pull request with the correction.

Verdicts aren't stored. They are worked out from the numbers, using the rules in [methodology.md](methodology.md). If the numbers are right but you disagree with a rule, say that. A change to a rule needs its own public pull request.

## Reply as a plugin's author

If you wrote a plugin that has a result here, you can have a reply shown next to its verdict. Open an ["Author's reply" issue](https://github.com/Ri4dH/dudcheck/issues/new/choose) with at most 500 characters and an `https` link to more detail. Please post it from an account that can be linked to the plugin, so that we know it's you.

If you send a pull request instead, change `authorReply` in your plugin's entry:

```json
"authorReply": {
  "text": "This tested version 1.4.0. Version 2 loads less text.",
  "url": "https://github.com/Example-Owner/example-plugin/issues/1",
  "date": "2026-12-20"
}
```

If the setup or a number was wrong, report that too. We correct confirmed errors. A reply doesn't change the verdict. You can also add your own study, with `plugin-author` as its `relationship`. We show that label.

## Code

Set up as in [step 2](#2-set-up). The specification is listed in [README.md](README.md). Start with [architecture.md](architecture.md). For a large change, open an issue first.

Before you open a pull request, run the full check, which includes the tests:

```sh
npm run check
```

Add a test that fails without your fix. Don't add a runtime dependency without asking.

To try the command itself, build it and run it. It isn't on npm yet.

```sh
npm run build
node dist/cli/main.js --version
```

### Write an importer

Use a script when a source has many results in raw files. For one or two results, write the files by hand. The rules are in [seed-data.md](seed-data.md#import-rules). [scripts/import-skill-placebo.ts](scripts/import-skill-placebo.ts) and [scripts/skill-placebo/](scripts/skill-placebo/) are the example to follow.

1. Download from a full commit, never from a branch. Use `download()` in `scripts/lib/`.
2. Check the source's layout with a `zod` schema, so that a change stops the import.
3. Confirm plugin names, versions and commits by hand, and record where, as `plugin-facts.ts` does.
4. Round with `roundComparison()`, which stops if rounding would change a verdict. Write with `writeImport()`.
5. Add an `import:<source>` script to `package.json`, tests with a small fixture in `tests/scripts/`, and the notice in `NOTICE.md`.
6. Run it twice. The second run must change nothing.

### Support another install location

If dudcheck misses plugins that Claude Code did install, it may need another `DiscoverySource`. Read [Discovery in architecture.md](architecture.md#discovery) first.

1. Say how you know about the location: a link to the documentation, or what you saw and in which Claude Code version.
2. Add the source in `src/discovery/`, and list it in `DISCOVERY_SOURCES` in `src/discovery/discover.ts`.
3. Only read. Return a warning for a file you can't read; don't throw. Never put a file's contents or an account id in a warning.
4. Add fixtures and tests in `tests/discovery/` for normal, empty, missing, malformed and unknown-version files. `fakeHome()` in `helpers.ts` makes a temporary home folder. **Make up the contents.** Don't copy files from your own computer.

## What not to submit

- Made-up numbers, or numbers you can't trace to a source.
- Estimates, or numbers read off a chart.
- Results from an AI summary of a study. Open the study itself.
- Bulk or scripted pull requests, or one change split into several.
- Files in `data/trials/`. Shared trials are planned for version 2 and don't exist yet.
- Opinions about a plugin or its author. We judge results, never people.

## Privacy

Issues and pull requests are public. Before you post:

- Never paste anything from `~/.claude`, above all settings files. They can hold secrets.
- Remove the names of private plugins, projects and accounts from any output or screenshot.
- Never include API keys or tokens. If you have posted one by accident, cancel it straight away. Deleting the post isn't enough.

**Security problems:** there is no private reporting route yet. Please don't describe the problem in public. Open a [blank issue](https://github.com/Ri4dH/dudcheck/issues/new/choose) that says only that you found one and need a private way to report it.

## Licences

The code is under the [MIT license](LICENSE). The data in `data/` is under [CC BY 4.0](data/LICENSE), and parts copied from studies keep the notices in [NOTICE.md](data/evidence/NOTICE.md). By contributing, you agree to share your work under the same terms, and confirm that you have the right to.

dudcheck is an unofficial project. It isn't made or endorsed by Anthropic.
