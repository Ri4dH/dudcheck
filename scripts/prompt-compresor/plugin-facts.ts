/**
 * What we confirmed by hand about each plugin, by the study's own name for the setup. Everything was
 * read at the tested commit, never run. The study recorded the full commit of each installed copy in
 * every run (`tool_version` in results.jsonl) and in manifest.json. If they differ, the import stops.
 *
 * How each was installed is in the study's configs/<name>/Dockerfile: a clone at a version tag, then
 * `claude plugin marketplace add` on the clone and `claude plugin install name@marketplace`.
 *
 * Setups we leave out, because they aren't Claude Code plugins: `rtk` (a program with a hook),
 * `headroom` (a proxy), and `claude-md-lean` and `claude-md-full` (the project's own CLAUDE.md).
 */
export interface PluginFacts {
  /** Display name: the `name` in the plugin manifest. */
  name: string;
  repo: string;
  commit: string;
  /** The `name` in the plugin manifest at the tested commit. */
  pluginNames: string[];
  /** `version` in the plugin manifest at the tested commit. */
  version: string;
  /** Where the facts above can be checked. */
  confirmedFrom: string[];
  /** What a reader needs to know about how this plugin was tested. */
  notes: string[];
}

export const PLUGIN_FACTS: Readonly<Record<string, PluginFacts>> = {
  caveman: {
    name: "caveman",
    repo: "JuliusBrussee/caveman",
    commit: "d262ab3882952a59312ff3537cd86d894523c5ab",
    pluginNames: ["caveman"],
    version: "4.0.1",
    confirmedFrom: [
      "https://github.com/JuliusBrussee/caveman/blob/d262ab3882952a59312ff3537cd86d894523c5ab/.claude-plugin/plugin.json",
      "https://github.com/JuliusBrussee/caveman/blob/d262ab3882952a59312ff3537cd86d894523c5ab/.claude-plugin/marketplace.json",
      "https://github.com/JuliusBrussee/caveman/blob/d262ab3882952a59312ff3537cd86d894523c5ab/README.md",
      "https://github.com/JuliusBrussee/caveman/blob/d262ab3882952a59312ff3537cd86d894523c5ab/INSTALL.md#L103",
    ],
    notes: [
      "Caveman starts switched off in scripted sessions (claude -p), which this study used. The study switched it on with the documented setting CAVEMAN_DEFAULT_MODE=caveman.",
      "Only the Claude Code plugin was tested. Caveman's README puts another install first, which adds more parts. Those weren't tested.",
    ],
  },
  "context-mode": {
    name: "context-mode",
    repo: "mksglu/context-mode",
    commit: "589d8214d56740a28b5f7bf63167743d586b0b40",
    pluginNames: ["context-mode"],
    version: "1.0.169",
    confirmedFrom: [
      "https://github.com/mksglu/context-mode/blob/589d8214d56740a28b5f7bf63167743d586b0b40/.claude-plugin/plugin.json",
      "https://github.com/mksglu/context-mode/blob/589d8214d56740a28b5f7bf63167743d586b0b40/.claude-plugin/marketplace.json",
      "https://github.com/mksglu/context-mode/blob/589d8214d56740a28b5f7bf63167743d586b0b40/README.md",
    ],
    notes: [
      // `tool_uses` in results.jsonl has no ctx_ tool in any of the 12 runs. The tokens are in REPORT.md.
      "Claude never used the plugin's own tools in these 12 runs. The result only shows the effect of its instructions, hooks and tool descriptions, which added about 14,500 tokens to the first prompt. Its main purpose, keeping large outputs out of the conversation, wasn't put to use.",
      // cost_change_pct per task in summary.csv: +207%, -15%, -32% and -8%.
      "Almost all of the increase in reported cost comes from one task. The study puts it down largely to the order of the runs.",
    ],
  },
  ponytail: {
    name: "ponytail",
    repo: "DietrichGebert/ponytail",
    commit: "16352ac229eb08a9598dcae48fe9f2b342567d86",
    pluginNames: ["ponytail"],
    version: "5.3.2",
    confirmedFrom: [
      "https://github.com/DietrichGebert/ponytail/blob/16352ac229eb08a9598dcae48fe9f2b342567d86/.claude-plugin/plugin.json",
      "https://github.com/DietrichGebert/ponytail/blob/16352ac229eb08a9598dcae48fe9f2b342567d86/.claude-plugin/marketplace.json",
      "https://github.com/DietrichGebert/ponytail/blob/16352ac229eb08a9598dcae48fe9f2b342567d86/README.md",
    ],
    notes: [
      // REPORT.md: 18%, 21% and 38% on the three tasks, 2% on the bug fix.
      "The study concludes that ponytail saved money on the three tasks with more code to write (18% to 38%), but hardly any on a small bug fix (2%).",
      // "Kvalita" in REPORT.md, and review_correctness in summary.csv: 4.13 with, 4.08 without.
      "Another model also reviewed the code. Its average score for correctness was about the same with and without the plugin. On the hardest task it was lower with the plugin (median 3.5 against 4), and in one run with the plugin it found a bug that the tests had missed.",
    ],
  },
};
