/**
 * What we confirmed by hand about the arm we import. Everything was read at the pinned commits,
 * never run.
 *
 * How it was installed is in `_setup_caveman` in the study's src/tokentrial/arms.py: the whole repo
 * with `--plugin-dir`, and CAVEMAN_DEFAULT_MODE=caveman. src/tokentrial/tools.py has the full commit
 * of each version, and its installer stops if the tag points to another one. In the raw logs, all 54
 * sessions list the plugin caveman 4.1.0, and its hooks report that caveman mode is on. The baseline
 * sessions list only the plugins built into Claude Code. Neither arm had skills or slash commands,
 * because the runner uses `--disable-slash-commands`.
 *
 * Left out:
 * - caveman 4.0.1 and 4.1.0 on claude-haiku-5-5, although our rules would have given HELPS. Claude Code
 *   updated itself from 2.1.252 to 2.1.322 during those runs, and `agentVersion` holds one version. The
 *   old version also made an extra paid call to name the session, but not if a plugin had a SessionStart
 *   hook. Without that call the study's own ratios are 0.939 [0.849, 1.044] and 0.956 [0.863, 1.069].
 *   The arms' different shares of runs on each version explain almost none of the saving.
 * - headroom, which is an API proxy, and rtk, a command-line tool. Neither is a plugin here.
 * - Comparisons with `noop-hook`, a start hook that does nothing. It is neither "no plugin" nor a
 *   placebo of the same length. The notes give its result.
 */
export interface ArmFacts {
  /** The study's own arm id. */
  arm: string;
  /** Display name: the `name` in the plugin manifest. */
  name: string;
  repo: string;
  commit: string;
  /** The `name` in `name@marketplace` for what was tested. */
  pluginNames: string[];
  /** `version` in the plugin manifest at the tested commit. */
  testedVersion: string;
  /** The hook event that every run with the plugin must have recorded. */
  hook: string;
  /** Where the facts above can be checked. */
  confirmedFrom: string[];
  /** What limits who the result applies to. Shown next to every verdict. */
  condition: string;
  /** What a reader needs to know about how this arm was tested. */
  notes: string[];
}

export const CAVEMAN: ArmFacts = {
  arm: "caveman-v4.1.0",
  name: "caveman",
  repo: "JuliusBrussee/caveman",
  commit: "1e91f1306d602d4ca23618701b1185575ae1869b",
  pluginNames: ["caveman"],
  testedVersion: "4.1.0",
  hook: "hook_response:SessionStart",
  condition: "with skills and slash commands switched off, the plugin's own included",
  confirmedFrom: [
    "https://github.com/JuliusBrussee/caveman/blob/1e91f1306d602d4ca23618701b1185575ae1869b/.claude-plugin/plugin.json",
    "https://github.com/JuliusBrussee/caveman/blob/1e91f1306d602d4ca23618701b1185575ae1869b/.claude-plugin/marketplace.json",
    "https://github.com/JuliusBrussee/caveman/blob/1e91f1306d602d4ca23618701b1185575ae1869b/INSTALL.md#L128",
  ],
  notes: [
    "Caveman starts switched off in scripted sessions (claude -p), which this study used. The study switched it on with the documented setting CAVEMAN_DEFAULT_MODE=caveman. It is on by default in interactive sessions.",
    "Only the Claude Code plugin's always-on rules were tested. Skills and slash commands were switched off in every run, so caveman's own weren't available. Caveman's README puts another install first, which adds more parts. Those weren't tested.",
    "The study also tested caveman on Haiku 5.5, where it came out 11 to 12% cheaper than no plugin. We left that out because Claude Code updated itself partway, so the runs mix two versions. On the older one, part of the saving came from a background call that any start hook skips. Without that call, or against a hook that does nothing, the study found no clear difference.",
  ],
};
