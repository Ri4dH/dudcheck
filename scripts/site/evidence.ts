import { caveats, costDetail, passDetail, resultText } from "../../src/cli/wording.js";
import type { Evidence } from "../../src/evidence/schemas.js";
import { modelName } from "../../src/settings/model.js";
import type { PluginFacts } from "./facts.js";
import { externalLink, html, type Content, type Html } from "./html.js";
import { sourceFileUrl } from "./links.js";
import { testedVersion } from "./verdicts.js";

const INTERVALS = html`<p class="aside">Square brackets hold 95% intervals: the range of effects that fits the results.</p>`;

/** All evidence for one plugin. Comparisons with a placebo are kept apart from the others. */
export function evidenceSections(facts: PluginFacts): Html[] {
  const { evidence, aboutPlugin } = facts;
  const without = evidence.filter(({ comparator }) => comparator === "none");
  const placebo = evidence.filter(({ comparator }) => comparator === "placebo");
  const sections: Html[] = [];
  if (!aboutPlugin && evidence.length > 0) {
    sections.push(html`<p class="warning">The evidence below is not about the plugin.</p>`);
  }
  if (without.length > 0) {
    sections.push(html`<section aria-labelledby="none">
<h2 id="none">Compared with ${aboutPlugin ? "no plugin" : "nothing added"}</h2>
${INTERVALS}
${without.map((item) => evidenceItem(item, facts))}</section>`);
  }
  if (placebo.length > 0) {
    sections.push(html`<section class="placebo" aria-labelledby="placebo">
<h2 id="placebo">Compared with a placebo</h2>
<p>Neutral text of the same length. This doesn’t decide the verdict. It asks whether the content matters, not whether to keep the plugin installed.</p>
${INTERVALS}
${placebo.map((item) => evidenceItem(item, facts))}</section>`);
  }
  return sections;
}

/** The same facts as `dudcheck show`. A test compares the two. */
function evidenceItem(item: Evidence, { entry, aboutPlugin }: PluginFacts): Html {
  const { study, subject, setup, sample, condition, notes } = item;
  const isPlacebo = item.comparator === "placebo";
  const effort = setup.effort === null ? "" : `, ${setup.effort} effort`;
  const relationship = study.relationship === "independent" ? "independent study" : undefined;

  const fields: [string, Content][] = [
    ["Result", isPlacebo || !aboutPlugin ? undefined : resultText(item)],
    ["Condition", condition],
    ["Cost", costDetail(item.cost)],
    ["Pass rate", passDetail(item.pass)],
    [
      "Sample",
      `${String(sample.tasks)} tasks, ${String(sample.runsPlugin)} runs with ` +
        `${aboutPlugin ? "the plugin" : "it"} and ${String(sample.runsComparator)} ` +
        (isPlacebo ? "with the placebo" : "without"),
    ],
    ["Model", `${modelName(setup.model)}${effort}, ${setup.agent} ${setup.agentVersion}`],
    ["Tested", testedVersion(entry, subject)],
    ["Study", [study.title, study.date, relationship, ...caveats([item])].filter(Boolean).join(", ")],
    ["Source", externalLink(study.url)],
    ["Numbers", sourceDetail(study)],
  ];
  return html`<article>
<h3>${modelName(setup.model)}, ${study.title}</h3>
<dl class="facts">
${fields.map(([name, value]) => (value === undefined ? undefined : html`<div><dt>${name}</dt><dd>${value}</dd></div>\n`))}</dl>
${notes.length === 0 ? undefined : html`<h4>Notes</h4>\n<ul>${notes.map((note) => html`<li>${note}</li>\n`)}</ul>\n`}</article>
`;
}

/** Where in the source the numbers are, and at which moment. */
export function sourceDetail(study: Evidence["study"]): Html | undefined {
  const { sourceFile, sourceCommit, archiveUrl, retrievedAt } = study;
  if (sourceCommit !== null) {
    const text = `${sourceFile === null ? "" : `${sourceFile} at `}commit ${sourceCommit}`;
    const url = sourceFileUrl(study);
    return url === undefined ? html`${text}` : externalLink(url, text);
  }
  if (archiveUrl === undefined) return undefined;
  return html`read on ${retrievedAt ?? "an unknown date"}, archived at ${externalLink(archiveUrl)}`;
}
