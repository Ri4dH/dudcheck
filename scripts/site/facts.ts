import { reportVerdicts, type VerdictReport } from "../../src/cli/report.js";
import type { Evidence, EvidenceIndex, PluginEntry } from "../../src/evidence/schemas.js";
import { compareText } from "../lib/json-file.js";

/** One plugin with everything its page, its badge and its row on the home page need. */
export interface PluginFacts {
  entry: PluginEntry;
  evidence: Evidence[];
  /** False when a study tested something else in the plugin's repo */
  aboutPlugin: boolean;
  verdicts: VerdictReport[];
}

/** Judges every plugin, in alphabetical order. The same steps as `dudcheck show`. */
export function collectFacts(index: EvidenceIndex): PluginFacts[] {
  return index.plugins
    .map((entry) => {
      const evidence = index.evidence.filter(({ pluginId }) => pluginId === entry.id);
      // Without a name or a hash, nothing installed can match: something else was tested.
      const aboutPlugin = entry.pluginNames.length > 0 || entry.contentHashes.length > 0;
      const verdicts = reportVerdicts(aboutPlugin ? evidence : []).map((report) =>
        aboutPlugin
          ? report
          : { ...report, summary: entry.notTested?.reason ?? "Something else in the repo was tested." },
      );
      return { entry, evidence, aboutPlugin, verdicts };
    })
    .sort(
      (a, b) =>
        compareText(a.entry.name.toLowerCase(), b.entry.name.toLowerCase()) ||
        compareText(a.entry.id, b.entry.id),
    );
}
