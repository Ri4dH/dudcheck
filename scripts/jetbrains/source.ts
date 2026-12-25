/**
 * Numbers from JetBrains' "token saver" series, each with the sentence, table cell or chart label
 * it was copied from. A web page has no stable raw file, so they are written down here.
 *
 * Read on 2026-12-24. The archived copy has the same text and the same chart data.
 *
 * Left out: part 1, about caveman
 * (https://blog.jetbrains.com/ai/2026/07/speak-to-ai-agents-like-cavemen-tosave-tokens/).
 * It doesn't say which commit or version of caveman was tested, and gives the per-task cost saving
 * only as "roughly" 10%.
 */
export interface Quoted<T> {
  value: T;
  quote: string;
}

export interface PonytailSource {
  title: string;
  url: string;
  archiveUrl: string;
  retrievedAt: string;
  /** `article:published_time` in the page. */
  date: string;
  /** The change on a typical task: a median over tasks, not a change in the total. */
  costChangePercent: Quoted<number>;
  /** Tasks with a valid run in both arms, and so also the runs without ponytail. */
  pairs: Quoted<number>;
  runsPlugin: Quoted<number>;
  agentVersion: Quoted<string>;
  model: Quoted<string>;
  effort: Quoted<string>;
  version: Quoted<string>;
  /** The post gives `short`. `value` is what GitHub resolved it to on 2026-12-24. */
  commit: Quoted<string> & { short: string };
}

const URL = "https://blog.jetbrains.com/ai/2026/07/ponytail-skill-claude-tested/";

/**
 * The arms, from the table under "Setup":
 *   Arm A: "stock Claude Code"
 *   Arm B: "ponytail v4.8.4: skill installed and its ruleset injected, byte-identical to the ruleset
 *   text its own SessionStart hook generates [...]. A close emulation of the shipped plugin's full
 *   mode, with three documented differences (no first-run statusline nudge, no subagent
 *   re-injection, ruleset appended after the task rather than before it)"
 * And from "Methodology notes": "Every trial audited for whether the ruleset reached the model —
 * 100% in the treatment arm, 0% in the baseline".
 */
export const PONYTAIL: PonytailSource = {
  title: "Ponytail Skill for Claude Code: Does It Really Cut Agent Code by 54%?",
  url: URL,
  archiveUrl: `https://web.archive.org/web/20261214111507/${URL}`,
  retrievedAt: "2026-12-24",
  date: "2026-07-28",
  costChangePercent: {
    value: -10.3,
    quote:
      "A typical task cost 10.3% less with ponytail installed: p=0.004 across 80 pairs, cheaper on " +
      "46 tasks and dearer on 34.",
  },
  pairs: {
    value: 80,
    quote: "SkillsBench, 80 paired tasks, auto-graded 0–1 with partial credit",
  },
  runsPlugin: {
    value: 80,
    quote: "Across 80 trials with the ruleset demonstrably in context, that happened once.",
  },
  agentVersion: {
    value: "2.1.201",
    quote: "Claude Code 2.1.201, headless, bypassPermissions, pinned in both arms",
  },
  model: { value: "claude-sonnet-5", quote: "claude-sonnet-5 at medium reasoning effort" },
  effort: { value: "medium", quote: "claude-sonnet-5 at medium reasoning effort" },
  version: { value: "4.8.4", quote: "ponytail pinned at commit 16f2980 (v4.8.4, MIT)" },
  commit: {
    value: "16f29800fd2681bdf24f3eb4ccffe38be3baec6b",
    short: "16f2980",
    quote: "ponytail pinned at commit 16f2980 (v4.8.4, MIT)",
  },
};

/**
 * What a reader must know. Quotes behind the numbers:
 * - "the median saving is −10.3%, but the spread around it is wide enough that a bootstrap interval
 *   on the median just touches zero"
 * - "Aggregate mean reward was 0.378 without and 0.334 with" (caption of the quality chart)
 * - "Nine tasks scored slightly worse, six slightly better, 65 identical"; "sign test p=0.61"
 * - "Seven of SkillsBench's 87 tasks are excluded"
 */
export const PONYTAIL_NOTES = [
  "The plugin itself wasn't installed. The ponytail skill was, and the text the plugin's SessionStart hook generates was added after each task. The study calls this a close emulation of the plugin's full mode. It lists three differences: no statusline message on first run, no rules for subagents, and the rules come after the task, not before.",
  "The skill never started by itself in the study's ten test sessions, so the rules were forced into every run. These results don't apply to a copied SKILL.md.",
  "The cost figure is the median change per task, not the change in total cost.",
  "The study calls the saving statistically solid: 46 tasks got cheaper and 34 dearer (p = 0.004). It also says that a bootstrap interval on the median \"just touches zero\", but doesn't publish the interval, so by our rules the result can't be clear.",
  "Pass rate wasn't published. The mean task score, which includes partial credit, was 0.334 with the ruleset and 0.378 without. 6 tasks scored better, 9 worse and 65 the same (p = 0.61). The study says it can only rule out large differences.",
  "One run per task and arm. 7 of the benchmark's 87 tasks were left out of both arms: one couldn't run, and six failed the same way in both.",
  "SkillsBench is mostly data, analysis and repair work, with few of the front-end tasks where ponytail claims its largest savings.",
  "JetBrains has no stake in ponytail that we know of. It sells its own AI coding tools, including JetBrains Context, which it also says lowers the cost of coding agents.",
];
