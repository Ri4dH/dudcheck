import type { VerdictReport } from "../../src/cli/report.js";
import { replyText } from "../../src/cli/wording.js";
import type { Evidence, PluginEntry } from "../../src/evidence/schemas.js";
import type { Verdict } from "../../src/verdict/combine.js";
import { externalLink, html, type Content, type Html } from "./html.js";
import { sourceFileUrl, testedCodeUrl } from "./links.js";

/** "COSTS MORE" -> "v-costs-more". The stylesheet has a colour for each. */
export const verdictClass = (verdict: Verdict) =>
  `v-${verdict.toLowerCase().replaceAll(" ", "-")}`;

export const verdictTag = (verdict: Verdict): Html =>
  html`<strong class="verdict ${verdictClass(verdict)}">${verdict}</strong>`;

/** Whatever must stand next to a verdict wherever it appears. */
export function qualifiers(
  { conditions, caveats }: Pick<VerdictReport, "conditions" | "caveats">,
  reply: PluginEntry["authorReply"] = null,
): Html | undefined {
  const lines: Content[] = [
    ...conditions,
    ...caveats,
    ...(reply === null ? [] : [externalLink(reply.url, replyText(reply.url))]),
  ];
  if (lines.length === 0) return undefined;
  return html`<ul class="qualifiers">${lines.map((line) => html`<li>${line}</li>`)}</ul>`;
}

/** "version 4.10.0, commit e3ba2aa...", linked to the code that was tested. */
export function testedVersion(entry: PluginEntry, subject: Evidence["subject"], length = 40): Html {
  const url = testedCodeUrl(entry, subject.commit);
  const commit = html`commit <code>${subject.commit.slice(0, length)}</code>`;
  const version = subject.version === null ? "" : `version ${subject.version}, `;
  return html`${version}${url === undefined ? commit : externalLink(url, commit)}`;
}

/** The study's name, linked to the file with the numbers if there is one. */
export const studyLink = (
  study: Pick<Evidence["study"], "title" | "url" | "sourceFile" | "sourceCommit">,
): Html =>
  externalLink(sourceFileUrl(study) ?? study.url, study.title);

/** Version, runs, date and source of each result behind a verdict. */
export const decidedBy = (report: VerdictReport, entry: PluginEntry, commitLength?: number): Html[] =>
  report.evidence.map((item) => {
    const { sample, date, study: title, testedVersion: version, testedCommit: commit } = item;
    const { runsPlugin, runsComparator } = sample;
    const runs =
      runsPlugin === runsComparator
        ? `${String(runsPlugin)} runs each with and without`
        : `${String(runsPlugin)} runs with, ${String(runsComparator)} without`;
    return html`${runs}, ${testedVersion(entry, { version, commit }, commitLength)}. Source: ${studyLink({ ...item, title })}, <time datetime="${date}">${date}</time>`;
  });
