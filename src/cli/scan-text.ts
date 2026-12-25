import type { EvidenceIndex } from "../evidence/schemas.js";
import type { VersionComparison } from "../identity/types.js";
import { modelName, type UserModel } from "../settings/model.js";
import type { PluginReport, ScanReport, VerdictReport } from "./report.js";
import { findEntries } from "./show.js";
import { paintVerdict, type Paint } from "./terminal.js";
import { NO_EVIDENCE, replyText } from "./wording.js";

const VERDICT_WIDTH = "CONFLICTING".length + 1;
/** Longer text doesn't widen the column for every other row. */
const MAX_NAME_WIDTH = 30;
const MAX_SUMMARY_WIDTH = 50;

interface Row {
  plugin: PluginReport;
  verdict: VerdictReport;
  summary: string;
  runs: string;
  /** Lines under the row */
  below: string[];
}

export function scanText(
  report: ScanReport,
  index: EvidenceIndex,
  model: UserModel | undefined,
  paint: Paint,
  all: boolean,
): string {
  const lines = [headline(report, model)];
  const listed = all ? report.plugins : report.plugins.filter((plugin) => !hasNothingToSay(plugin));
  const rows = listed.flatMap((plugin) =>
    plugin.verdicts.map((verdict) => toRow(plugin, verdict, model)),
  );
  const hidden = report.plugins.length - listed.length;
  if (report.plugins.length > 0) lines.push("");
  if (rows.length > 0) lines.push(...table(rows, paint));
  if (hidden > 0) {
    const untested = paintVerdict(paint, "UNTESTED", VERDICT_WIDTH);
    lines.push(`  ${untested}${String(hidden)} with no evidence yet (--all lists them)`);
  }
  const footer = footerLines(report, index, model);
  if (footer.length > 0) lines.push("", ...footer.map((line) => `  ${line}`));
  return `${lines.join("\n")}\n`;
}

/** No evidence, and no reason why. A plugin with a reason keeps its own row. */
const hasNothingToSay = ({ verdicts, authorReply }: PluginReport): boolean =>
  authorReply === null &&
  verdicts.every(({ verdict, summary }) => verdict === "UNTESTED" && summary === NO_EVIDENCE);

function headline({ found, withEvidence, plugins }: ScanReport, model: UserModel | undefined) {
  const start =
    `dudcheck: ${String(found)} plugin${found === 1 ? "" : "s"} found, ` +
    `${String(withEvidence)} with evidence`;
  if (model?.exact !== true) return start;
  const others = plugins.filter(({ verdicts }) => verdicts.some((item) => item.model !== null));
  const rest = others.length - withEvidence;
  const more = rest === 0 ? "" : `, ${String(rest)} for other models only`;
  return `${start} for ${modelName(model.id)}${more}`;
}

function toRow(plugin: PluginReport, verdict: VerdictReport, model: UserModel | undefined): Row {
  const named =
    verdict.model !== null && (model?.exact !== true || verdict.modelMatch !== "exact")
      ? ` (${modelName(verdict.model)})`
      : "";
  // A reason is a sentence, so it gets its own line.
  const isReason = plugin.match === "not-tested";
  return {
    plugin,
    verdict,
    summary: isReason ? "" : verdict.summary + named,
    runs: verdict.runs === null ? "" : `${String(verdict.runs)} runs`,
    below: [
      ...(isReason ? [verdict.summary] : []),
      ...verdict.conditions,
      ...verdict.caveats,
      ...(plugin.authorReply === null ? [] : [replyText(plugin.authorReply.url)]),
    ],
  };
}

function table(rows: readonly Row[], paint: Paint): string[] {
  const width = (texts: string[], max: number) =>
    Math.min(max, Math.max(...texts.map(({ length }) => length)));
  const nameWidth = width(rows.map(({ plugin }) => plugin.name), MAX_NAME_WIDTH);
  const summaryWidth = width(rows.map(({ summary }) => summary), MAX_SUMMARY_WIDTH);
  const indent = " ".repeat(2 + VERDICT_WIDTH);

  return rows.flatMap(({ plugin, verdict, summary, runs, below }) => {
    const cells = [
      plugin.name.padEnd(nameWidth),
      summary.padEnd(summaryWidth),
      runs,
      plugin.disabled === true ? "(disabled)" : "",
    ];
    const text = cells.join("  ").trimEnd();
    return [
      `  ${paintVerdict(paint, verdict.verdict, VERDICT_WIDTH)}${text}`,
      ...below.map((line) => indent + line),
    ];
  });
}

const VERSION_LINES: readonly (readonly [VersionComparison, string])[] = [
  ["different", "Not the version or commit you have"],
  ["same-version", "Same version, commit unknown"],
  ["unknown", "Can't compare the version you have"],
];

function footerLines(
  { plugins }: ScanReport,
  index: EvidenceIndex,
  model: UserModel | undefined,
): string[] {
  const tested = plugins.filter(({ verdicts }) => verdicts.some((item) => item.model !== null));
  const [first] = tested;
  if (first === undefined) return [];

  const models = tested.flatMap(({ verdicts }) => verdicts.flatMap((item) => item.model ?? []));
  const names = [...new Set(models)].sort().map(modelName);
  const lines = [`Tested with: ${names.join(", ")}, on short standard tasks`];
  if (model === undefined) {
    lines.push("Your model isn't known, so each row names the model tested. Set it with --model.");
  } else if (!model.exact) {
    lines.push(`"${model.id}" can mean different models, so each row names the model tested.`);
  }

  for (const [comparison, text] of VERSION_LINES) {
    const matching = tested.filter(({ verdicts }) =>
      verdicts.some(({ evidence }) =>
        evidence.some(({ installedVersion }) => installedVersion === comparison),
      ),
    );
    const unique = [...new Set(matching.map(({ name }) => name))];
    if (unique.length > 0) lines.push(`${text}: ${unique.join(", ")}`);
  }

  // Suggest only what `show` will understand.
  const id = first.pluginId ?? "";
  const byName = findEntries(index.plugins, first.name);
  const unambiguous = byName.length === 1 && byName[0]?.id === id;
  lines.push(`Details: dudcheck show ${unambiguous ? first.name : id}`);
  return lines;
}
