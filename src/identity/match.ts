import type { DiscoveredPlugin } from "../discovery/types.js";
import type { Evidence, PluginEntry } from "../evidence/schemas.js";
import type { Match, VersionComparison } from "./types.js";

/** How to say each comparison. */
export const VERSION_TEXT: Readonly<Record<VersionComparison, string>> = {
  same: "same commit",
  "same-version": "same version, commit unknown",
  different: "different version or commit",
  unknown: "version can't be compared",
};

/** Matches one installed plugin or skill to the database. See "Identity" in architecture.md. */
export function matchPlugin(plugin: DiscoveredPlugin, entries: readonly PluginEntry[]): Match {
  const exact = idsOf(entries.filter((entry) => isExact(plugin, entry)));
  const [only, ...others] = exact;
  if (only !== undefined && others.length === 0) return { kind: "exact", pluginId: only };
  // If several entries fit equally well, choosing one would be a guess.
  if (exact.length > 0) return { kind: "possible", pluginIds: exact };

  const [passedOver, ...more] = entries.filter((entry) => isNotTested(plugin, entry));
  if (passedOver?.notTested !== undefined && more.length === 0) {
    return { kind: "not-tested", pluginId: passedOver.id, reason: passedOver.notTested.reason };
  }

  const possible = idsOf(entries.filter((entry) => sharesName(plugin, entry)));
  return possible.length > 0 ? { kind: "possible", pluginIds: possible } : { kind: "none" };
}

const idsOf = (entries: readonly PluginEntry[]) => [...new Set(entries.map(({ id }) => id))].sort();

function isExact(plugin: DiscoveredPlugin, entry: PluginEntry): boolean {
  if (plugin.kind === "skill") {
    return plugin.contentHash !== undefined && entry.contentHashes.includes(plugin.contentHash);
  }
  return (
    plugin.sourceRepo?.toLowerCase() === entry.repo.toLowerCase() &&
    entry.pluginNames.includes(ownName(plugin))
  );
}

/** A marketplace chooses the name it lists a plugin under. The plugin's own name is what counts. */
const ownName = (plugin: DiscoveredPlugin) => plugin.manifestName ?? plugin.name;

function isNotTested(plugin: DiscoveredPlugin, { notTested }: PluginEntry): boolean {
  if (plugin.kind === "skill" || plugin.sourceRepo === undefined) return false;
  return (
    notTested !== undefined &&
    notTested.repos.includes(plugin.sourceRepo.toLowerCase()) &&
    notTested.pluginNames.includes(ownName(plugin))
  );
}

function sharesName(plugin: DiscoveredPlugin, entry: PluginEntry): boolean {
  const names = [entry.name, ...entry.pluginNames, ...(entry.notTested?.pluginNames ?? [])];
  const known = names.map((name) => name.toLowerCase());
  return [plugin.name, plugin.manifestName].some(
    (name) => name !== undefined && known.includes(name.toLowerCase()),
  );
}

/**
 * The evidence for a match. The only way to get from an installed plugin to a verdict: it gives
 * nothing unless the match is exact, so a shared name can never produce one.
 */
export function evidenceFor(match: Match, evidence: readonly Evidence[]): Evidence[] {
  if (match.kind !== "exact") return [];
  return evidence.filter(({ pluginId }) => pluginId === match.pluginId);
}

/** "v1.2.0" -> "1.2.0" */
const withoutPrefix = (version: string) => version.replace(/^v(?=\d)/i, "");

/** Compares the installed copy with the one that was tested (`subject` in the evidence). */
export function compareVersion(
  installed: Pick<DiscoveredPlugin, "version" | "commit">,
  subject: Evidence["subject"],
): VersionComparison {
  // Authors can push commits without changing the version, so a commit says more.
  if (installed.commit !== undefined) {
    return subject.commit.startsWith(installed.commit.toLowerCase()) ? "same" : "different";
  }
  if (installed.version === undefined || subject.version === null) return "unknown";
  const installedVersion = withoutPrefix(installed.version);
  const testedVersion = withoutPrefix(subject.version);
  if (installedVersion === testedVersion) return "same-version";
  // A name or a checksum can't be compared with a number.
  const numbered = /^\d+(\.\d+)+/;
  const comparable = numbered.test(installedVersion) && numbered.test(testedVersion);
  return comparable ? "different" : "unknown";
}
