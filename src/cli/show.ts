import { cleanText } from "../discovery/text.js";
import type { Evidence, PluginEntry } from "../evidence/schemas.js";
import { modelName } from "../settings/model.js";
import { type CommandInput, EXIT } from "./context.js";
import { reportVerdicts, type VerdictReport } from "./report.js";
import { createPaint, type Paint, paintVerdict, printNotices, toJson } from "./terminal.js";
import { caveats, costDetail, passDetail, resultText } from "./wording.js";

/** Without a name or a hash, nothing installed can match: something else was tested. */
export const isAboutPlugin = ({ pluginNames, contentHashes }: PluginEntry): boolean =>
  pluginNames.length > 0 || contentHashes.length > 0;

/**
 * Entries with this id. If there are none, those with this repo, and then those with this name.
 * When a repo has an entry for its plugin and others for its parts, the plugin's is meant.
 */
export function findEntries(entries: readonly PluginEntry[], wanted: string): PluginEntry[] {
  const text = wanted.toLowerCase();
  const tests: ((entry: PluginEntry) => boolean)[] = [
    ({ id }) => id === text,
    ({ repo, notTested }) => repo === text || (notTested?.repos.includes(text) ?? false),
    ({ name, pluginNames, notTested }) =>
      [name, ...pluginNames, ...(notTested?.pluginNames ?? [])].some(
        (known) => known.toLowerCase() === text,
      ),
  ];
  for (const test of tests) {
    const found = entries.filter(test);
    const plugins = found.filter(isAboutPlugin);
    if (plugins.length === 1) return plugins;
    if (found.length > 0) return found;
  }
  return [];
}

export function show({ cli, flags, loaded }: CommandInput, wanted: string): number {
  const { index, source, notices } = loaded;
  const found = findEntries(index.plugins, wanted);
  const [entry, ...others] = found;
  if (entry === undefined) {
    cli.stderr(
      `dudcheck: No evidence for "${cleanText(wanted)}". Use an entry id, owner/repo or a ` +
        "plugin name. Run dudcheck to see the plugins you have.\n",
    );
    return EXIT.badInput;
  }
  if (others.length > 0) {
    const ids = found.map(({ id }) => `  ${id}\n`).join("");
    cli.stderr(`dudcheck: "${cleanText(wanted)}" fits more than one entry. Use one of:\n${ids}`);
    return EXIT.badInput;
  }

  const evidence = index.evidence.filter(({ pluginId }) => pluginId === entry.id);
  const aboutPlugin = isAboutPlugin(entry);
  const related = index.plugins
    .filter(({ id, repo }) => repo === entry.repo && id !== entry.id)
    .map(({ id }) => id);
  const reason = entry.notTested?.reason ?? null;
  const verdicts = reportVerdicts(aboutPlugin ? evidence : []);

  if (flags.json) {
    cli.stdout(
      toJson({
        schemaVersion: 1,
        index: { source, generatedAt: index.generatedAt, dataCommit: index.dataCommit },
        plugin: entry,
        aboutPlugin,
        reason,
        verdicts,
        evidence,
        related,
        warnings: notices,
      }),
    );
    return EXIT.ok;
  }
  printNotices(cli, notices);
  cli.stdout(showText({ entry, evidence, aboutPlugin, reason, verdicts, related }, createPaint(cli)));
  return EXIT.ok;
}

interface ShowReport {
  entry: PluginEntry;
  evidence: readonly Evidence[];
  aboutPlugin: boolean;
  reason: string | null;
  verdicts: readonly VerdictReport[];
  /** Ids of the repo's other entries */
  related: readonly string[];
}

function showText(report: ShowReport, paint: Paint): string {
  const { entry, evidence, aboutPlugin, reason, verdicts, related } = report;
  const lines = [`${paint("bold", entry.name)}  ${entry.repo}`, entry.homepage, ""];

  for (const { verdict, model, summary, conditions, caveats: extra } of verdicts) {
    const text = model === null ? summary : `${summary} (${modelName(model)})`;
    const width = verdict.length + 2;
    const shown = aboutPlugin ? text : (reason ?? "Something else in the repo was tested.");
    lines.push(`  ${paintVerdict(paint, verdict, width)}${shown}`);
    for (const line of [...conditions, ...extra]) lines.push(" ".repeat(2 + width) + line);
  }
  if (aboutPlugin && reason !== null) lines.push("", `  Other plugins in this repo: ${reason}`);
  if (!aboutPlugin && evidence.length > 0) {
    lines.push("", "  The evidence below is not about the plugin.");
  }

  const order = [...evidence].sort((a, b) => (a.comparator < b.comparator ? -1 : 0));
  for (const item of order) lines.push("", ...evidenceLines(item, aboutPlugin, paint));

  if (entry.authorReply !== null) {
    const { text, url, date } = entry.authorReply;
    lines.push("", `  ${paint("bold", "Author's reply")}, ${date}`, `    ${text}`, `    ${url}`);
  }
  if (related.length > 0) lines.push("");
  for (const id of related) lines.push(`  Also from this repo: dudcheck show ${id}`);
  lines.push("", "  These are short standard tasks, not long sessions on your own code.");
  return `${lines.join("\n")}\n`;
}

function evidenceLines(item: Evidence, aboutPlugin: boolean, paint: Paint): string[] {
  const { study, subject, setup, sample, condition } = item;
  const isPlacebo = item.comparator === "placebo";
  const subjectName = aboutPlugin ? "the plugin" : "it";
  const title = isPlacebo
    ? "Compared with a placebo"
    : `Compared with ${aboutPlugin ? "no plugin" : "nothing added"}`;
  const about = isPlacebo ? ", neutral text of the same length. This doesn't decide the verdict." : "";
  const tested = subject.version === null ? "" : `version ${subject.version}, `;
  const effort = setup.effort === null ? "" : `, ${setup.effort} effort`;
  const versus = isPlacebo ? "with the placebo" : "without";
  const relationship = study.relationship === "independent" ? "independent study" : undefined;

  const fields: [string, string | undefined][] = [
    // The verdict above covers this one when it is the only comparison with no plugin.
    ["Result", isPlacebo || !aboutPlugin ? undefined : resultText(item)],
    ["Condition", condition],
    ["Cost", costDetail(item.cost)],
    ["Pass rate", passDetail(item.pass)],
    [
      "Sample",
      `${String(sample.tasks)} tasks, ${String(sample.runsPlugin)} runs with ${subjectName} ` +
        `and ${String(sample.runsComparator)} ${versus}`,
    ],
    ["Model", `${modelName(setup.model)}${effort}, ${setup.agent} ${setup.agentVersion}`],
    ["Tested", `${tested}commit ${subject.commit}`],
    ["Study", [study.title, study.date, relationship, ...caveats([item])].filter(Boolean).join(", ")],
    ["Source", study.url],
    ["", sourceLine(study)],
  ];
  return [
    `  ${paint("bold", title)}${about}`,
    ...fields.flatMap(([name, text]) =>
      text === undefined ? [] : [`    ${name.padEnd(11)}${text}`],
    ),
    ...item.notes.map((note) => `    - ${note}`),
  ];
}

function sourceLine(study: Evidence["study"]): string | undefined {
  const { sourceFile, sourceCommit, archiveUrl, retrievedAt } = study;
  if (sourceFile !== null && sourceCommit !== null) return `${sourceFile} at commit ${sourceCommit}`;
  if (sourceCommit !== null) return `commit ${sourceCommit}`;
  return archiveUrl && `read on ${retrievedAt ?? "an unknown date"}, archived at ${archiveUrl}`;
}
