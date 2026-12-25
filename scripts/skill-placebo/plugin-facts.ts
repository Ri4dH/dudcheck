import type { PluginEntry } from "../../src/evidence/schemas.js";

/**
 * What we confirmed by hand about each plugin skill-placebo tested, by the study's own skill id.
 *
 * Every fact was read from the plugin's repo at the tested commit, never run. If the import moves to
 * another commit, it stops until these are confirmed again.
 *
 * How the plugins were loaded is in the study's src/skill_placebo/arms.py: the root of each repo as
 * one plugin (`CLAUDE_CODE_PLUGIN_DIRS`), except karpathy. The result.json of every main trial
 * records the same.
 */
export interface PluginFacts {
  /** Display name: the `name` in the plugin manifest. */
  name: string;
  /** The `name` in `name@marketplace` for what was tested. Empty if no plugin was tested. */
  pluginNames: string[];
  /** `contentHash()` of the SKILL.md, only if that one file is all that was tested. */
  contentHashes: string[];
  contentHashReason: string;
  /** What limits who the results apply to. Shown next to every verdict. */
  condition?: string;
  /** Plugins of the repo that the study passed over for something else, and why. */
  notTested?: NonNullable<PluginEntry["notTested"]>;
  /** `version` in the plugin manifest at the tested commit. */
  testedVersion: string | null;
  commit: string;
  /** Where the facts above can be checked. */
  confirmedFrom: string[];
  /** What a reader needs to know about how this plugin was tested. */
  notes: string[];
  /**
   * How the study's own verdict changes with the cache write price in `CACHE_PRICE_NOTE`: its
   * method and seed, which reproduce its published values exactly, run on the recorded costs.
   */
  placeboNote?: string;
}

export const PLUGIN_FACTS: Readonly<Record<string, PluginFacts>> = {
  "agent-skills": {
    name: "agent-skills",
    pluginNames: ["agent-skills"],
    contentHashes: [],
    contentHashReason:
      "25 skills, 9 commands and 4 agents were loaded, not one SKILL.md.",
    testedVersion: "0.6.11",
    commit: "2686b620fc1fed2e8f60c704839c766b8594c6b6",
    confirmedFrom: [
      "https://github.com/addyosmani/agent-skills/blob/2686b620fc1fed2e8f60c704839c766b8594c6b6/.claude-plugin/plugin.json",
      "https://github.com/addyosmani/agent-skills/blob/2686b620fc1fed2e8f60c704839c766b8594c6b6/.claude-plugin/marketplace.json",
    ],
    placeboNote:
      "With the recorded costs, the study's own verdict would be \"no better than placebo\" (adjusted p = 0.066 instead of 0.049).",
    notes: [],
  },
  caveman: {
    name: "caveman",
    pluginNames: ["caveman"],
    contentHashes: [],
    contentHashReason:
      "20 skills, agents and hooks were loaded, not one SKILL.md.",
    testedVersion: "2.7.0",
    commit: "2fd153c67988e980fb0b2455c90832159a6a5a25",
    confirmedFrom: [
      "https://github.com/JuliusBrussee/caveman/blob/2fd153c67988e980fb0b2455c90832159a6a5a25/.claude-plugin/plugin.json",
      "https://github.com/JuliusBrussee/caveman/blob/2fd153c67988e980fb0b2455c90832159a6a5a25/.claude-plugin/marketplace.json",
    ],
    notes: [],
  },
  "compound-engineering": {
    name: "compound-engineering",
    pluginNames: ["compound-engineering"],
    contentHashes: [],
    contentHashReason:
      "36 skills were loaded, not one SKILL.md.",
    testedVersion: "3.29.0",
    commit: "e80c5c40440b90672d78f032f6dfaedc0daeb292",
    confirmedFrom: [
      "https://github.com/EveryInc/compound-engineering-plugin/blob/e80c5c40440b90672d78f032f6dfaedc0daeb292/.claude-plugin/plugin.json",
      "https://github.com/EveryInc/compound-engineering-plugin/blob/e80c5c40440b90672d78f032f6dfaedc0daeb292/.claude-plugin/marketplace.json",
    ],
    notes: [
      "The README says to run /ce-setup after installing. We found no sign that the study ran it.",
    ],
  },
  "i-have-adhd": {
    name: "i-have-adhd",
    pluginNames: ["i-have-adhd"],
    contentHashes: [],
    contentHashReason:
      "The one SKILL.md was tested together with the plugin's SessionStart hook, which loads it in every session. On its own it only loads when used, so it isn't the same item.",
    condition: "always-on mode only",
    testedVersion: "0.3.0",
    commit: "839872f9d1cd634fed642b4589ce7226199cc15f",
    confirmedFrom: [
      "https://github.com/ayghri/i-have-adhd/blob/839872f9d1cd634fed642b4589ce7226199cc15f/.claude-plugin/plugin.json",
      "https://github.com/ayghri/i-have-adhd/blob/839872f9d1cd634fed642b4589ce7226199cc15f/.claude-plugin/marketplace.json",
      "https://github.com/ayghri/i-have-adhd/blob/839872f9d1cd634fed642b4589ce7226199cc15f/INSTALL.md#L149-L161",
      "https://github.com/ayghri/i-have-adhd/blob/839872f9d1cd634fed642b4589ce7226199cc15f/hooks/hooks.json",
    ],
    placeboNote:
      "With the recorded costs, the study's own verdict would be \"beats placebo\" (adjusted p = 0.045 instead of 0.095).",
    notes: [
      "Tested with the optional always-on flag set (~/.claude/.i-have-adhd-always). Without it, the rules only load when you use /i-have-adhd.",
      "In 2 of this plugin's 30 runs, the agent's last message had a question and a scripted reply told it to go ahead. The same rule applied to every arm.",
    ],
  },
  karpathy: {
    name: "andrej-karpathy-skills",
    pluginNames: [],
    contentHashes: [],
    contentHashReason:
      "CLAUDE.md was tested, not skills/karpathy-guidelines/SKILL.md.",
    notTested: {
      pluginNames: ["andrej-karpathy-skills"],
      // The README still gives the old address. GitHub redirected it here on 2026-12-24.
      repos: ["multica-ai/andrej-karpathy-skills", "forrestchang/andrej-karpathy-skills"],
      reason: "The study tested the repo's CLAUDE.md, not the plugin.",
    },
    testedVersion: null,
    commit: "2c606141936f1eeef17fa3043a72095b4765b9c2",
    confirmedFrom: [
      "https://github.com/multica-ai/andrej-karpathy-skills/blob/2c606141936f1eeef17fa3043a72095b4765b9c2/.claude-plugin/plugin.json",
      "https://github.com/multica-ai/andrej-karpathy-skills/blob/2c606141936f1eeef17fa3043a72095b4765b9c2/.claude-plugin/marketplace.json",
      "https://github.com/multica-ai/andrej-karpathy-skills/blob/2c606141936f1eeef17fa3043a72095b4765b9c2/README.md#L99-L126",
      "https://github.com/multica-ai/andrej-karpathy-skills/blob/2c606141936f1eeef17fa3043a72095b4765b9c2/CLAUDE.md",
    ],
    notes: [
      "Tested as the repo's CLAUDE.md in the user-level config folder, so it loaded in every session. The README recommends the andrej-karpathy-skills plugin instead, whose full text only loads when used, so its effect may differ.",
    ],
  },
  mattpocock: {
    name: "mattpocock-skills",
    pluginNames: ["mattpocock-skills"],
    contentHashes: [],
    contentHashReason:
      "25 skills were loaded, not one SKILL.md.",
    testedVersion: "1.2.3",
    commit: "c55ee46073ed923f86ce59a5eb3b6d895095d1b7",
    confirmedFrom: [
      "https://github.com/mattpocock/skills/blob/c55ee46073ed923f86ce59a5eb3b6d895095d1b7/.claude-plugin/plugin.json",
      "https://github.com/mattpocock/skills/blob/c55ee46073ed923f86ce59a5eb3b6d895095d1b7/.claude-plugin/marketplace.json",
    ],
    notes: [
      "The README says to run /setup-matt-pocock-skills once per repo. The study's research notes say to skip it, because it asks questions.",
    ],
  },
  "planning-with-files": {
    name: "planning-with-files",
    pluginNames: ["planning-with-files"],
    contentHashes: [],
    contentHashReason:
      "The skill was tested together with the plugin's hooks and commands, so its SKILL.md alone isn't the same item.",
    testedVersion: "3.21.0",
    commit: "51c1caa27f9fefe259e45a7cc92fa79ee8787cd7",
    confirmedFrom: [
      "https://github.com/OthmanAdi/planning-with-files/blob/51c1caa27f9fefe259e45a7cc92fa79ee8787cd7/.claude-plugin/plugin.json",
      "https://github.com/OthmanAdi/planning-with-files/blob/51c1caa27f9fefe259e45a7cc92fa79ee8787cd7/.claude-plugin/marketplace.json",
    ],
    notes: [
      "This plugin is for long tasks: its README says the plan survives /clear and lost context. These tasks take minutes, so that benefit wasn't measured.",
    ],
  },
  ponytail: {
    name: "ponytail",
    pluginNames: ["ponytail"],
    contentHashes: [],
    contentHashReason:
      "6 skills and hooks were loaded, not one SKILL.md.",
    testedVersion: "4.10.0",
    commit: "e3ba2aa6f1e6f0bc4d69eb09c9f0d0a93af56156",
    confirmedFrom: [
      "https://github.com/DietrichGebert/ponytail/blob/e3ba2aa6f1e6f0bc4d69eb09c9f0d0a93af56156/.claude-plugin/plugin.json",
      "https://github.com/DietrichGebert/ponytail/blob/e3ba2aa6f1e6f0bc4d69eb09c9f0d0a93af56156/.claude-plugin/marketplace.json",
    ],
    placeboNote:
      "With the recorded costs, the study's own verdict would be \"no better than placebo\" (adjusted p = 0.095 instead of 0.049).",
    notes: [
      "In 1 of this plugin's 30 runs, the agent's last message had a question and a scripted reply told it to go ahead. The same rule applied to every arm.",
    ],
  },
  superpowers: {
    name: "superpowers",
    pluginNames: ["superpowers"],
    contentHashes: [],
    contentHashReason:
      "15 skills and a hook were loaded, not one SKILL.md.",
    testedVersion: "6.4.2",
    commit: "8ca22dba9a94f28898bbce59f2537ff4d87c747d",
    confirmedFrom: [
      "https://github.com/obra/superpowers/blob/8ca22dba9a94f28898bbce59f2537ff4d87c747d/.claude-plugin/plugin.json",
      "https://github.com/obra/superpowers/blob/8ca22dba9a94f28898bbce59f2537ff4d87c747d/.claude-plugin/marketplace.json",
    ],
    notes: [
      "Superpowers is built around planning and working with you. These tasks take minutes, and questions got only a scripted go-ahead, so any benefit on larger work wasn't measured.",
    ],
  },
};
