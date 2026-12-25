# Security, privacy and terms

## Privacy

- `scan` and `show` make one network request at most: downloading the public index. It carries no plugin names, identifiers or model.
- No telemetry, analytics, accounts or cookies.
- `--share` cards list only plugins that are in the public database.
- Trial files hold only the fields in [data-format.md](data-format.md). `submit` prints the full file before anything is published.
- Trials use our tasks, never the user's code.

## Untrusted input

| Input | Handling |
|---|---|
| Index, data files, Claude Code's own files | Validate with a schema. Limit size and nesting |
| Claude Code's settings files | They can hold secrets. Take only `model` and `enabledPlugins`. Never print, cache or log anything else, and never show file contents in an error, including text quoted by `JSON.parse` errors |
| Ids and names used in paths | Allow only `[a-z0-9._-]`, reject `..`, resolve, then check the result is inside the allowed folder |
| Text shown in the terminal | Strip control characters and escape sequences |
| Text shown on the website and in SVGs | Escape it. Allow only `https` links. No raw HTML |
| Paths and names passed to other programs | Pass as an argument list, never through a shell |
| Symbolic links in downloaded plugins | Reject links that point outside the folder |

## Running other people's plugins

A trial runs a stranger's code on the user's computer. Anthropic's documentation says eval isolation "isn't a boundary against the plugin's own code". Malicious skills are a real problem: JFrog [confirmed malware loaders in 4,628](https://research.jfrog.com/post/leaderboardcoup-skills-sh-campaign-windows-infostealer/) in December 2026.

- Only run plugins listed in `data/plugins/`, at a commit a maintainer has approved.
- Name the source and say plainly that its code will run. Default to no.
- Say that being listed isn't a security review.
- Recommend a container, virtual machine or spare account.
- Keep a blocklist in the index, and refuse those plugins.
- Never pass `--trust-plugin` without the user's yes.
- Hidden checks run code that Claude wrote. Use a time limit, the temporary workspace and a minimal environment without API keys.

## Fake or biased results

Anyone can edit a JSON file, so submissions can't be proven honest. Reduce the harm:

1. One GitHub account per contributor, and `relationship` must be declared.
2. Cap any one contributor at 20% of a plugin's pooled runs.
3. Require at least 5 contributors before publishing a pooled verdict.
4. Re-run a random 5% of trials ourselves, and compare.
5. Investigate outliers, but exclude data only for a written reason that doesn't depend on which direction the result points. Log every exclusion publicly.
6. Results from a plugin's author or a competitor are shown but not pooled.

Describe pooled results as "submitted by volunteers", not "verified".

## Claude accounts and terms

Read [Legal and compliance](https://code.claude.com/docs/en/legal-and-compliance.md) again before building version 2.

- Lookup doesn't use Claude at all, so none of this affects version 1.
- Anthropic doesn't permit third-party developers to "route requests through Free, Pro, Max, or Ultra plan credentials on behalf of their users", or to handle sign-in tokens. It says developers building products "should use API key authentication".
- The same page allows an end user to sign in to the unmodified Claude Code program with their own subscription.
- It doesn't address a local tool that starts the user's own `claude`. **Ask Anthropic in writing before releasing `trial`.** Until they answer, support API keys only.
- Never read credential files, the keychain or token variables. Leave sign-in to Claude Code.
- Don't suggest pooling, lending or sharing subscriptions.
- Don't use Anthropic's logo or imply endorsement. State that the project is unofficial.

## Fairness to plugin authors

- Tell authors before publishing a `HURTS` or `COSTS MORE` verdict from our own trials, and give them 7 days to point out setup errors.
- Show their reply next to the verdict.
- Correct confirmed errors quickly, and keep a public corrections log.
- Judge results, never people.

## Project hygiene

Publish to npm from CI with provenance. Require two-factor sign-in for maintainers. Include a `SECURITY.md` with a private reporting route. Never commit secrets.
