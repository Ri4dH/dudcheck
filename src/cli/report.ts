import type { DiscoveredPlugin } from "../discovery/types.js";
import type { Evidence, EvidenceIndex, PluginEntry } from "../evidence/schemas.js";
import { compareVersion, evidenceFor, matchPlugin } from "../identity/match.js";
import type { VersionComparison } from "../identity/types.js";
import type { UserModel } from "../settings/model.js";
import type { Settings } from "../settings/settings.js";
import { judgePlugin, type ModelJudgement, type ModelMatch, type Verdict } from "../verdict/combine.js";
import { judgeEvidence, mixedDirection, type MixedDirection } from "../verdict/verdict.js";
import { caveats, PLACEBO_ONLY, summarize } from "./wording.js";

/** One piece of evidence behind a verdict, as printed by `--json`. */
export interface EvidenceReport {
  verdict: Verdict;
  /** Which way a `MIXED` result points. `null` for other verdicts */
  direction: MixedDirection | null;
  study: string;
  url: string;
  sourceFile: string | null;
  sourceCommit: string | null;
  date: string;
  relationship: Evidence["study"]["relationship"];
  activation: Evidence["setup"]["activation"];
  condition: string | null;
  testedVersion: string | null;
  testedCommit: string;
  /** How the installed copy compares with the tested one. `null` in `show` */
  installedVersion: VersionComparison | null;
  sample: Evidence["sample"];
  cost: Evidence["cost"];
  pass: Evidence["pass"];
}

export interface VerdictReport {
  verdict: Verdict;
  /** The model tested. `null` only for `UNTESTED` */
  model: string | null;
  modelMatch: ModelMatch | null;
  /** Always show these next to the verdict */
  conditions: string[];
  caveats: string[];
  summary: string;
  /** Per arm, in the study the summary quotes */
  runs: number | null;
  evidence: EvidenceReport[];
}

export interface PluginReport {
  name: string;
  marketplace: string | null;
  kind: DiscoveredPlugin["kind"];
  scope: DiscoveredPlugin["scope"];
  version: string | null;
  commit: string | null;
  /** `null` when the settings can't tell */
  disabled: boolean | null;
  match: "exact" | "not-tested" | "possible" | "none";
  /** The entry in the database, for an exact match or one the study passed over */
  pluginId: string | null;
  /** Entries that share only the name */
  possibleIds: string[];
  verdicts: VerdictReport[];
  /** Always show it next to the verdicts */
  authorReply: PluginEntry["authorReply"];
}

export interface ScanReport {
  schemaVersion: 1;
  index: { source: string; generatedAt: string; dataCommit: string };
  /** The user's model. An alias such as "opus" when that is what is set. `null` if not known */
  model: string | null;
  found: number;
  /** For the user's exact model if it is known, else for any */
  withEvidence: number;
  plugins: PluginReport[];
  warnings: string[];
}

const VERDICT_ORDER: readonly Verdict[] = [
  "HURTS",
  "COSTS MORE",
  "MIXED",
  "CONFLICTING",
  "DUD",
  "HELPS",
  "UNCLEAR",
  "UNTESTED",
];

/** One report per verdict of `judgePlugin()`. */
export function reportVerdicts(
  evidence: readonly Evidence[],
  userModel?: string,
  installed?: DiscoveredPlugin,
): VerdictReport[] {
  const reports = judgePlugin(evidence, userModel).map((item) => reportVerdict(item, installed));
  const [first] = reports;
  if (first?.verdict === "UNTESTED" && evidence.length > 0) first.summary = PLACEBO_ONLY;
  return reports;
}

function reportVerdict(
  judgement: ModelJudgement<Evidence>,
  installed?: DiscoveredPlugin,
): VerdictReport {
  const { verdict, model, modelMatch, conditions, deciding } = judgement;
  return {
    verdict,
    model,
    modelMatch,
    conditions,
    caveats: caveats(deciding),
    ...summarize(judgement),
    evidence: deciding.map((item) => ({
      verdict: judgeEvidence(item).verdict,
      direction: mixedDirection(item),
      study: item.study.title,
      url: item.study.url,
      sourceFile: item.study.sourceFile,
      sourceCommit: item.study.sourceCommit,
      date: item.study.date,
      relationship: item.study.relationship,
      activation: item.setup.activation,
      condition: item.condition ?? null,
      testedVersion: item.subject.version,
      testedCommit: item.subject.commit,
      installedVersion: installed === undefined ? null : compareVersion(installed, item.subject),
      sample: item.sample,
      cost: item.cost,
      pass: item.pass,
    })),
  };
}

function reportPlugin(
  plugin: DiscoveredPlugin,
  index: EvidenceIndex,
  settings: Settings,
  model: UserModel | undefined,
): PluginReport {
  const match = matchPlugin(plugin, index.plugins);
  const verdicts = reportVerdicts(evidenceFor(match, index.evidence), model?.id, plugin);
  const entry =
    match.kind === "exact" ? index.plugins.find(({ id }) => id === match.pluginId) : undefined;
  const possibleIds = match.kind === "possible" ? match.pluginIds : [];
  const [first] = verdicts;
  if (first?.verdict === "UNTESTED") {
    if (match.kind === "not-tested") first.summary = match.reason;
    if (match.kind === "possible") {
      const repos = possibleIds.map((id) => index.plugins.find((entry) => entry.id === id)?.repo ?? id);
      first.summary = `might be ${repos.join(" or ")}${repos.length === 1 ? ", only the name matches" : ""}`;
    }
  }
  return {
    name: plugin.name,
    marketplace: plugin.marketplace ?? null,
    kind: plugin.kind,
    scope: plugin.scope,
    version: plugin.version ?? null,
    commit: plugin.commit ?? null,
    disabled: isDisabled(plugin, settings),
    match: match.kind,
    pluginId: "pluginId" in match ? match.pluginId : null,
    possibleIds,
    verdicts,
    authorReply: entry?.authorReply ?? null,
  };
}

/** `enabledPlugins` covers plugins only, not plain skills. */
function isDisabled({ kind, name, marketplace }: DiscoveredPlugin, settings: Settings) {
  if (kind === "skill" || marketplace === undefined) return false;
  return settings.isDisabled(`${name}@${marketplace}`) ?? null;
}

export function buildReport(input: {
  plugins: readonly DiscoveredPlugin[];
  index: EvidenceIndex;
  source: string;
  settings: Settings;
  model: UserModel | undefined;
  warnings: string[];
}): ScanReport {
  const { index, settings, model, source, warnings } = input;
  const plugins = input.plugins.map((plugin) => reportPlugin(plugin, index, settings, model));
  const hasEvidence = ({ verdicts }: PluginReport) =>
    verdicts.some((item) =>
      model?.exact === true ? item.modelMatch === "exact" : item.model !== null,
    );
  // A plugin's rows stay together, with the closest model first. The gravest places them.
  const rank = ({ verdicts }: PluginReport) =>
    Math.min(...verdicts.map(({ verdict }) => VERDICT_ORDER.indexOf(verdict)));
  return {
    schemaVersion: 1,
    index: { source, generatedAt: index.generatedAt, dataCommit: index.dataCommit },
    model: model?.id ?? null,
    found: plugins.length,
    withEvidence: plugins.filter(hasEvidence).length,
    // The sort is stable, and discovery already sorts by name.
    plugins: plugins.sort((a, b) => rank(a) - rank(b)),
    warnings,
  };
}
