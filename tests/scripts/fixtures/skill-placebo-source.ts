import type { PluginFacts } from "../../../scripts/skill-placebo/plugin-facts.js";

/**
 * A made-up source in the shape of skill-placebo's files, with invented numbers and repos.
 * Functions, so tests can edit their copy.
 */
const COMMIT_ALPHA = "a".repeat(40);
const COMMIT_BETA = "b".repeat(40);

const vsNoSkill = () => ({
  cost_vs_baseline: {
    ratio: 1.2345678,
    ratio_ci: [1.1111111, 1.4567891],
    ratio_p: 0.01,
    n_tasks: 12,
    n_treat: 24,
    n_control: 25,
  },
  pass_vs_baseline: {
    diff_pp: -3.3333333333333326,
    diff_ci_pp: [-10.000000000000009, 9.999999999999998],
    pass_arm: 0.8333333333333334,
    pass_baseline: 0.8666666666666667,
  },
});

const vsPlacebo = () => ({
  verdict: "no better than placebo",
  n_tasks: 12,
  n_treat: 24,
  n_control: 26,
  pass_treat: 0.8333333333333334,
  pass_control: 0.7666666666666667,
  ratio: 0.7654321,
  ratio_ci: [0.6543219, 0.8765432],
  diff_pp: 6.666666666666665,
  diff_ci_pp: [1.24, 13.333333333333341],
  placebo: "placebo-x",
});

export const resultsFixture = () => ({
  meta: {
    harness: "claude-code",
    model: "made-up-model-1",
    cli_version: "9.9.9",
    date: "2030-01-02",
  },
  vs_baseline: { beta: vsNoSkill(), alpha: vsNoSkill() },
  comparisons: { alpha: vsPlacebo(), beta: vsPlacebo() },
});

export const lockFixture = () => ({
  note: "made up",
  skills: [
    { id: "beta", repo: "Some-Owner/Beta.Repo", sha: COMMIT_BETA, stars: 1 },
    { id: "alpha", repo: "alpha-owner/alpha", sha: COMMIT_ALPHA, stars: 2 },
  ],
});

export const factsFixture = (): Record<string, PluginFacts> => ({
  alpha: {
    name: "alpha",
    pluginNames: ["alpha-plugin"],
    contentHashes: [],
    contentHashReason: "made up",
    testedVersion: "1.0.0",
    commit: COMMIT_ALPHA,
    confirmedFrom: [`https://github.com/alpha-owner/alpha/blob/${COMMIT_ALPHA}/plugin.json`],
    notes: ["A note about alpha."],
  },
  beta: {
    name: "beta",
    pluginNames: [],
    contentHashes: [],
    contentHashReason: "made up",
    testedVersion: null,
    commit: COMMIT_BETA,
    confirmedFrom: [`https://github.com/Some-Owner/Beta.Repo/blob/${COMMIT_BETA}/plugin.json`],
    notes: [],
  },
});
