/** The two JSON examples from data-format.md. Functions, so tests can edit their copy. */
export const pluginExample = () => ({
  schemaVersion: 1,
  id: "dietrichgebert--ponytail",
  name: "ponytail",
  repo: "dietrichgebert/ponytail",
  pluginNames: ["ponytail"],
  contentHashes: [] as string[],
  homepage: "https://github.com/DietrichGebert/ponytail",
  authorReply: null as unknown,
});

export const evidenceExample = () => ({
  schemaVersion: 1,
  pluginId: "dietrichgebert--ponytail",
  study: {
    id: "skill-placebo-v0.1.1",
    title: "skill-placebo",
    url: "https://github.com/simonether/skill-placebo",
    sourceFile: "results/main/claude-code.json",
    sourceCommit: "caeb74c060f5c9523d101abc926b5a309f85d693",
    license: "MIT",
    date: "2026-09-30",
    relationship: "independent",
  },
  subject: { commit: "e3ba2aa6f1e6f0bc4d69eb09c9f0d0a93af56156", version: "4.10.0" },
  setup: {
    agent: "claude-code",
    agentVersion: "2.1.282",
    model: "claude-opus-5-5",
    effort: "medium",
    activation: "installed-as-documented",
  },
  comparator: "none",
  sample: { tasks: 15, runsPlugin: 30, runsComparator: 30 },
  cost: { ratio: 0.989, ci95: [0.809, 1.126] },
  pass: { plugin: 0.9, comparator: 0.867, diffPp: 3.3, ciPp95: [0.0, 10.0] },
  notes: [] as string[],
});
