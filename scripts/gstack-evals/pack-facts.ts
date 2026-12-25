import type { Evidence } from "../../src/evidence/schemas.js";

/**
 * What we confirmed by hand about each pack we import, by the study's own arm id. Everything was read
 * at the tested commit, never run. If the study's files say something else, the import stops.
 *
 * How each pack was installed is in lanes/outcome-skills/h2h/arms/recipes.ts, and what each task
 * started with is in `entries` in the plan's prereg.json. The three here went in with
 * `claude plugin install`.
 *
 * Arms we leave out:
 * - `gsd` was installed by its own npx installer, `tstack` by copying skill folders and `gstack` by
 *   its ./setup script. None of them was a plugin.
 * - `gstack-pony` has a plugin, ponystack, but it was only tested on top of gstack. The study
 *   compares it with gstack, not with nothing.
 * - `gstack-oneline` is one sentence added to the task.
 */
export interface PackFacts {
  /** The id in data/plugins/. */
  id: string;
  /** Display name: the `name` in the plugin manifest. */
  name: string;
  repo: string;
  commit: string;
  pluginNames: string[];
  /** `version` in the plugin manifest at the tested commit. */
  testedVersion: string;
  activation: Evidence["setup"]["activation"];
  condition?: string;
  /** In how many of the pack's sessions the study's records have each of these signs of use. */
  markers: Readonly<Record<string, number>>;
  /** Where the facts above can be checked. */
  confirmedFrom: string[];
  /** What a reader needs to know about how this pack was tested. */
  notes: string[];
}

export const PACK_FACTS: Readonly<Record<string, PackFacts>> = {
  superpowers: {
    id: "obra--superpowers",
    name: "superpowers",
    repo: "obra/superpowers",
    commit: "22f0b463e7a5e579904dd6211a520321035526f7",
    pluginNames: ["superpowers"],
    testedVersion: "7.0.2",
    // Tasks were given as they are. The plugin's SessionStart hook did the rest, as for any user.
    activation: "installed-as-documented",
    markers: {
      "session:You have superpowers.": 160,
      "skill:superpowers:systematic-debugging": 2,
    },
    confirmedFrom: [
      "https://github.com/obra/superpowers/blob/22f0b463e7a5e579904dd6211a520321035526f7/.claude-plugin/plugin.json",
    ],
    notes: [
      "The plugin's start-up text loaded in all 160 sessions, but Claude started one of its skills in only 2. So this shows what having it installed did on plain tasks, not what its skills do when used. The study itself draws no conclusion about how well the plugin's method works.",
      "Superpowers is built around planning and working with you. These were single tasks with nobody there to answer, so any benefit on larger work wasn't measured.",
    ],
  },
  "agent-skills": {
    id: "addyosmani--agent-skills",
    name: "agent-skills",
    repo: "addyosmani/agent-skills",
    commit: "39b723ceebf81474d0557c1fecd01eddab585563",
    pluginNames: ["agent-skills"],
    testedVersion: "0.6.16",
    // The README documents the commands, but also says that skills start by themselves. Here a
    // command always started them, which many users wouldn't type.
    activation: "forced",
    condition: "each task started with one of its commands, such as /agent-skills:test",
    markers: {
      "command:/agent-skills:test": 150,
      "command:/agent-skills:spec": 10,
      "command:/agent-skills:build": 10,
    },
    confirmedFrom: [
      "https://github.com/addyosmani/agent-skills/blob/39b723ceebf81474d0557c1fecd01eddab585563/.claude-plugin/plugin.json",
      "https://github.com/addyosmani/agent-skills/blob/39b723ceebf81474d0557c1fecd01eddab585563/.claude-plugin/marketplace.json",
      "https://github.com/addyosmani/agent-skills/blob/39b723ceebf81474d0557c1fecd01eddab585563/README.md",
      "https://github.com/addyosmani/agent-skills/blob/39b723ceebf81474d0557c1fecd01eddab585563/.claude/commands/test.md",
    ],
    notes: [
      "The study started every bug and security task with /agent-skills:test, and every feature with /agent-skills:spec, then /agent-skills:build auto. The plugin's skills can also start by themselves. That wasn't tested, and may cost less or more.",
      // `exposure` in stage2-analysis.json, and "Exposure for agent-skills" in the results page.
      "The study found the plugin's full steps, such as a failing test before the fix, in 28 of the 100 ordinary tasks and 19 of the 60 security fixes. It therefore says the plugin wasn't used as designed and draws no conclusion about it. It also says that its count may be far too low.",
      "The study also installed the Chrome DevTools MCP server, which one of the plugin's skills asks for. The plugin doesn't install it by itself.",
    ],
  },
  pstack: {
    id: "cursor--plugins--pstack",
    name: "pstack",
    repo: "cursor/plugins",
    commit: "3dbd22ff12742fb28c9700b9760baa29ed41dc13",
    pluginNames: ["pstack"],
    testedVersion: "0.15.36",
    // The README says to type this command at the start of a task. The skill has
    // `disable-model-invocation: true`, so there is no other way to start it.
    activation: "installed-as-documented",
    condition: "each task started with the command /pstack:poteto-mode",
    markers: { "command:/pstack:poteto-mode": 160 },
    confirmedFrom: [
      "https://github.com/cursor/plugins/blob/3dbd22ff12742fb28c9700b9760baa29ed41dc13/.claude-plugin/marketplace.json",
      "https://github.com/cursor/plugins/blob/3dbd22ff12742fb28c9700b9760baa29ed41dc13/harness/pstack/claude-code/.claude-plugin/plugin.json",
      "https://github.com/cursor/plugins/blob/3dbd22ff12742fb28c9700b9760baa29ed41dc13/harness/pstack/claude-code/README.md",
      "https://github.com/cursor/plugins/blob/3dbd22ff12742fb28c9700b9760baa29ed41dc13/harness/pstack/claude-code/skills/poteto-mode/SKILL.md",
      "https://github.com/cursor/plugins/blob/3dbd22ff12742fb28c9700b9760baa29ed41dc13/harness/pstack/claude-code/docs/harness/claude-code.md",
    ],
    notes: [
      "The study started every task with /pstack:poteto-mode, as pstack's README recommends. Claude can't start that skill by itself, so these results don't apply to tasks where you don't type it.",
      "The command's instructions loaded in all 160 sessions, but Claude then made no skill calls, used no subagents and never opened a todo list. The study therefore says pstack wasn't used as designed and draws no conclusion about it. pstack's guide for Claude Code has Claude read its other skills as files, which that count can miss.",
      "The study skipped the README's first step, /pstack:setup-pstack, which chooses models. A few skills that pstack calls come from another plugin that its Claude Code marketplace doesn't have.",
    ],
  },
};
