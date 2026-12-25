import type { PluginEntry } from "../../src/evidence/schemas.js";

/**
 * What we confirmed by hand about each arm we import, by the study's own arm id. Everything was read
 * at the tested commit, never run. If the study's manifest says something else, the import stops.
 *
 * How each arm was installed is in `install` in the study's skillbench/agents/claude_code.py: a
 * plugin as the whole repo with `--plugin-dir`, a memory file as the project's CLAUDE.md, and
 * nothing for `none`. Every kept record in runs.jsonl lists the same in `install`.
 *
 * Arms we leave out:
 * - `placebo` and `concise` are controls, not plugins.
 * - `caveman-micro` is six lines of text for CLAUDE.md. Its repo has no plugin or SKILL.md.
 * - Every comparison with `placebo`. It is one text for all arms, not one of each arm's length. In
 *   the transcripts, it adds about 1,490 tokens to the first prompt (median). karpathy adds 1,070,
 *   ponytail 2,060, superpowers 2,190 and caveman 4,060.
 */
export interface ArmFacts {
  /** Display name: the `name` in the plugin manifest. */
  name: string;
  repo: string;
  commit: string;
  /** The `name` in `name@marketplace` for what was tested. Empty if no plugin was tested. */
  pluginNames: string[];
  /** Plugins of the repo that the study passed over for something else, and why. */
  notTested?: NonNullable<PluginEntry["notTested"]>;
  /** `version` in the plugin manifest at the tested commit. */
  testedVersion: string | null;
  /** The file that was tested, if it wasn't the whole plugin. */
  path: string | null;
  /** Environment variables the study set for this arm only. */
  env: Record<string, string> | null;
  /** Where the facts above can be checked. */
  confirmedFrom: string[];
  /** What a reader needs to know about how this arm was tested. */
  notes: string[];
}

export const ARM_FACTS: Readonly<Record<string, ArmFacts>> = {
  caveman: {
    name: "caveman",
    repo: "JuliusBrussee/caveman",
    commit: "4bf8898b31c93326a5e5d90999241a1c15b52ed2",
    pluginNames: ["caveman"],
    testedVersion: "4.0.1",
    path: null,
    // "caveman" is also the default in interactive sessions: `getDefaultMode` in caveman-config.js.
    env: { CAVEMAN_DEFAULT_MODE: "caveman" },
    confirmedFrom: [
      "https://github.com/JuliusBrussee/caveman/blob/4bf8898b31c93326a5e5d90999241a1c15b52ed2/.claude-plugin/plugin.json",
      "https://github.com/JuliusBrussee/caveman/blob/4bf8898b31c93326a5e5d90999241a1c15b52ed2/.claude-plugin/marketplace.json",
      "https://github.com/JuliusBrussee/caveman/blob/4bf8898b31c93326a5e5d90999241a1c15b52ed2/README.md",
      "https://github.com/JuliusBrussee/caveman/blob/4bf8898b31c93326a5e5d90999241a1c15b52ed2/INSTALL.md#L128",
      "https://github.com/JuliusBrussee/caveman/blob/4bf8898b31c93326a5e5d90999241a1c15b52ed2/src/hooks/caveman-config.js",
    ],
    notes: [
      "Caveman starts switched off in scripted sessions (claude -p), which this study used. The study switched it on with the documented setting CAVEMAN_DEFAULT_MODE=caveman, to match a normal interactive session.",
      "Only the Claude Code plugin was tested. Caveman's README puts another install first, which adds more parts, such as shrinking what the model reads. Those weren't tested.",
    ],
  },
  karpathy: {
    name: "andrej-karpathy-skills",
    repo: "multica-ai/andrej-karpathy-skills",
    commit: "2c606141936f1eeef17fa3043a72095b4765b9c2",
    pluginNames: [],
    // The same entry as skill-placebo's, which tested the same file at the same commit.
    notTested: {
      pluginNames: ["andrej-karpathy-skills"],
      repos: ["multica-ai/andrej-karpathy-skills", "forrestchang/andrej-karpathy-skills"],
      reason: "The study tested the repo's CLAUDE.md, not the plugin.",
    },
    testedVersion: null,
    path: "CLAUDE.md",
    env: null,
    confirmedFrom: [
      "https://github.com/multica-ai/andrej-karpathy-skills/blob/2c606141936f1eeef17fa3043a72095b4765b9c2/.claude-plugin/plugin.json",
      "https://github.com/multica-ai/andrej-karpathy-skills/blob/2c606141936f1eeef17fa3043a72095b4765b9c2/README.md",
      "https://github.com/multica-ai/andrej-karpathy-skills/blob/2c606141936f1eeef17fa3043a72095b4765b9c2/CLAUDE.md",
    ],
    notes: [
      "Tested as the repo's CLAUDE.md in the project folder, the README's option B, so it loaded in every session. The README recommends the andrej-karpathy-skills plugin instead, whose full text only loads when used, so its effect may differ.",
    ],
  },
  ponytail: {
    name: "ponytail",
    repo: "DietrichGebert/ponytail",
    commit: "96608e078b2d5ea607c5c3b8b5a54d1c1fba6846",
    pluginNames: ["ponytail"],
    testedVersion: "5.3.3",
    path: null,
    env: null,
    confirmedFrom: [
      "https://github.com/DietrichGebert/ponytail/blob/96608e078b2d5ea607c5c3b8b5a54d1c1fba6846/.claude-plugin/plugin.json",
      "https://github.com/DietrichGebert/ponytail/blob/96608e078b2d5ea607c5c3b8b5a54d1c1fba6846/.claude-plugin/marketplace.json",
    ],
    notes: [],
  },
  superpowers: {
    name: "superpowers",
    repo: "obra/superpowers",
    commit: "22f0b463e7a5e579904dd6211a520321035526f7",
    pluginNames: ["superpowers"],
    testedVersion: "7.0.2",
    path: null,
    env: null,
    confirmedFrom: [
      "https://github.com/obra/superpowers/blob/22f0b463e7a5e579904dd6211a520321035526f7/.claude-plugin/plugin.json",
      "https://github.com/obra/superpowers/blob/22f0b463e7a5e579904dd6211a520321035526f7/.claude-plugin/marketplace.json",
    ],
    notes: [
      "Superpowers is built around planning and working with you. These were small, well-described fixes with nobody there to answer, so any benefit on larger work wasn't measured.",
    ],
  },
};
