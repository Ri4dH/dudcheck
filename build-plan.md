# Build plan

This is an order of dependencies, not a schedule. Finish each acceptance check before moving on.

## Version 1: lookup

### 1. Project setup
TypeScript, tests, linting and CI on three operating systems. MIT for code. Choose a license for the data, such as CC BY 4.0, that is compatible with imported sources.
**Done when** CI passes on an empty command that prints its version.

### 2. Schemas and verdicts
`zod` schemas, and verdict rules as pure functions, written test-first.
**Done when** tests cover all eight rules, touching-the-boundary cases and missing intervals, and the nine seed rows give the verdicts in [seed-data.md](seed-data.md).

### 3. Seed data and index
skill-placebo importer, data checks and `build-index`.
**Done when** one command rebuilds the same index from the sources, and a deliberately broken file fails the checks.

### 4. Discovery and identity
Sources, matching and fixtures.
**Done when** it finds every plugin on a real machine, never matches on name alone, and survives malformed files with a warning.

### 5. `scan` and `show`
Output, `--json`, `--offline` and cache. Read the model and disabled plugins from the settings, as in [architecture.md](architecture.md).
**Done when** the output follows [cli.md](cli.md), a cached run takes under one second on an M1 Mac, a network capture shows only the index download, every verdict shows its condition, and tests with made-up secrets in the settings files show that none reach the output, the cache or an error message.

### 6. More evidence
Import the other sources and contact their authors.
**Done when** at least 15 plugins have evidence, each checked by a second person or a separate review pass.

### 7. Website, badges and contributor guide
A page per plugin, the methodology, corrections log, badge SVGs, `CONTRIBUTING.md`, issue and PR templates.
**Done when** someone new adds an evidence file from the guide alone.

### 8. Release
Repeat the competitor search, reserve the names, publish to npm and follow [launch.md](launch.md).

## Gate: is version 2 worth building?

Decide four weeks after launch. These thresholds are starting judgements; fix them before launch and don't move them afterwards.

| Signal | Continue | Stop or rethink |
|---|---|---|
| Weekly npm downloads in week 4 | 300 or more | Under 100 |
| Outside contributors with a merged PR | 5 or more | 0 or 1 |
| People asking to test an "untested" plugin | 10 or more | Under 3 |

If two or more signals say stop, keep the lookup running and don't build trials. In between, talk to users first.

## Version 2: trials

### 9. Technical checks
The five checks in [trials.md](trials.md), and Anthropic's answer about subscription use.
**Done when** the answers are written down, and `none` against `none` shows no difference.

### 10. Tasks
Twelve tasks and a validator.
**Done when** every task meets the acceptance rules.

### 11. Trial runner
**Done when** tests with a stand-in `claude` cover success, timeout, API error, cost limit and interruption, and one real trial matches a manual run.

### 12. Pooling
**Done when** simulated data with no effect gives a false verdict no more than 5% of the time across all checkpoints, simulated data with a known effect recovers it, and shuffling the input order changes nothing.

### 13. Submission and audit
**Done when** a submitted file is validated in CI without running any submitted code, and contributor caps are enforced.

## First task for a coding agent

> Read every file in `docs/dudcheck/`. Build milestones 1 and 2 only. Write the verdict tests first, using the nine rows in `seed-data.md`. Don't start milestone 3 until all tests pass, and don't add runtime dependencies other than `zod`.
