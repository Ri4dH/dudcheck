/**
 * What we confirmed by hand about each tool we import. Everything was read at the tested commit,
 * never run. If the study's own files say something else, the import stops.
 *
 * Tools we leave out, because neither was tested as a Claude Code plugin:
 * - `graphify`: the study built its graph beforehand and told Claude about it in the prompt.
 * - `rtk`: a program that the study registered as a hook in a settings file.
 */
export interface ToolFacts {
  /** The study's name for it in results_all.json. */
  condition: string;
  /** Its command line, in harness/agents/. */
  agentFile: string;
  /** The `name` in the plugin manifest. The study uses the same one. */
  name: string;
  repo: string;
  commit: string;
  /** The `name` in `name@marketplace` for what was tested. */
  pluginNames: string[];
  /** `version` in the plugin manifest at the tested commit. */
  testedVersion: string;
  /** What the study passed to `--plugin-dir`. */
  pluginDir: string;
  /** Environment variables the study set for this tool only. */
  env: Record<string, string>;
  /** Finished runs that were dropped and repeated: the table in METHODOLOGY.md, section 6. */
  repeatedRuns: number;
  /** What those runs cost together, in dollars: the same table. */
  repeatedCost: number;
  /** Where the facts above can be checked. */
  confirmedFrom: string[];
  /** What a reader needs to know about how this tool was tested. */
  notes: string[];
}

/** The same table's number for the runs with nothing added. */
export const REPEATED_CONTROL_RUNS = 1;
export const REPEATED_CONTROL_COST = 21.37;

export const TOOL_FACTS: Readonly<Record<string, ToolFacts>> = {
  caveman: {
    condition: "sonnet_caveman",
    agentFile: "claude_code_sonnet55_caveman1f951f.json",
    name: "caveman",
    repo: "JuliusBrussee/caveman",
    // The study gives 1f951fb4ad40. GitHub gives the full commit.
    commit: "1f951fb4ad40ba63302c6e7f987147e034d599d9",
    pluginNames: ["caveman"],
    testedVersion: "4.0.1",
    pluginDir: "<PLUGIN_CACHE>/caveman/caveman/1f951fb4ad40",
    env: { CAVEMAN_DEFAULT_MODE: "caveman" },
    repeatedRuns: 3,
    repeatedCost: 45.21,
    confirmedFrom: [
      "https://github.com/JuliusBrussee/caveman/blob/1f951fb4ad40ba63302c6e7f987147e034d599d9/.claude-plugin/plugin.json",
      "https://github.com/JuliusBrussee/caveman/blob/1f951fb4ad40ba63302c6e7f987147e034d599d9/INSTALL.md#L103",
    ],
    notes: [
      "Caveman starts switched off in scripted sessions (claude -p), which this study used. The study switched it on with the documented setting CAVEMAN_DEFAULT_MODE=caveman.",
      "Only the Claude Code plugin was tested. Caveman's README puts another install first, which adds more parts. Those weren't tested.",
      "The tested commit is newer than the 4.0.1 release, although its manifest still says 4.0.1.",
    ],
  },
  ponytail: {
    condition: "sonnet_ponytail",
    agentFile: "claude_code_sonnet55_ponytail532.json",
    name: "ponytail",
    repo: "DietrichGebert/ponytail",
    // The tag v5.3.2 points to it.
    commit: "16352ac229eb08a9598dcae48fe9f2b342567d86",
    pluginNames: ["ponytail"],
    testedVersion: "5.3.2",
    pluginDir: "<PLUGIN_CACHE>/ponytail/ponytail/5.3.2",
    env: {},
    repeatedRuns: 8,
    repeatedCost: 103.84,
    confirmedFrom: [
      "https://github.com/DietrichGebert/ponytail/blob/16352ac229eb08a9598dcae48fe9f2b342567d86/.claude-plugin/plugin.json",
      "https://github.com/DietrichGebert/ponytail/blob/16352ac229eb08a9598dcae48fe9f2b342567d86/hooks/claude-codex-hooks.json",
      "https://github.com/DietrichGebert/ponytail/blob/16352ac229eb08a9598dcae48fe9f2b342567d86/README.md",
    ],
    notes: [],
  },
};
