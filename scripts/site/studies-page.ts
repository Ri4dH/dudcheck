import { caveats } from "../../src/cli/wording.js";
import type { Evidence } from "../../src/evidence/schemas.js";
import { modelName } from "../../src/settings/model.js";
import type { PluginFacts } from "./facts.js";
import { externalLink, html, type Content, type Html } from "./html.js";
import type { Page } from "./layout.js";
import { sourceDetail } from "./evidence.js";
import { pluginPage } from "./links.js";

/** The license notices of copied data, published next to the data as those licenses ask. */
export const NOTICE_FILE = "notices.txt";

interface Result {
  item: Evidence;
  facts: PluginFacts;
}

export function createStudiesPage(plugins: readonly PluginFacts[]): Page {
  const studies = new Map<string, Result[]>();
  for (const facts of plugins) {
    for (const item of facts.evidence) {
      const key = `${item.study.id} ${item.study.url}`;
      studies.set(key, [...(studies.get(key) ?? []), { item, facts }]);
    }
  }
  const sorted = [...studies].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, results]) => results);
  return {
    file: "studies.html",
    title: "Studies | dudcheck",
    description: "The published studies behind dudcheck’s evidence, with their licenses and limits.",
    content: html`<h1>Studies</h1>
<p class="lead">All evidence here was published by others. dudcheck’s verdicts are its own: they are calculated from each study’s numbers by <a href="methodology.html">the same rules</a>, and can differ from what the study itself concludes. Different studies are never averaged.</p>
${sorted.length === 0 ? html`<p>No studies yet.</p>` : sorted.map(studySection)}
<p>The <a href="${NOTICE_FILE}">license notices</a> cover everything copied from these studies.</p>`,
  };
}

/** Each different value once, in order. */
const unique = (values: readonly string[]) => [...new Set(values)].sort();

function studySection(results: readonly Result[], i: number): Html {
  const [first] = results;
  if (first === undefined) return html``;
  const items = results.map(({ item }) => item);
  const { study } = first.item;
  const id = `study-${String(i + 1)}`;
  const sources = new Map(
    items.flatMap((item) => {
      const detail = sourceDetail(item.study);
      return detail === undefined ? [] : [[detail.text, detail] as const];
    }),
  );
  const relationships = unique(
    items.map((item) =>
      item.study.relationship === "independent"
        ? "independent study"
        : caveats([{ ...item, setup: { ...item.setup, activation: "installed-as-documented" } }]).join(""),
    ),
  );
  const fields: [string, Content][] = [
    ["Source", externalLink(study.url)],
    ["Numbers", [...sources.values()].map((detail) => html`<p>${detail}</p>`)],
    ["Published", unique(items.map((item) => item.study.date)).join(", ")],
    [
      "License",
      unique(
        items.map((item) => item.study.license ?? "none found, so we cite the numbers and copy no files"),
      ).join(", "),
    ],
    ["Relationship", relationships.join(", ")],
    ["Models", unique(items.map(({ setup }) => modelName(setup.model))).join(", ")],
  ];
  return html`<section aria-labelledby="${id}">
<h2 id="${id}">${study.title}</h2>
<dl class="facts">
${fields.map(([name, value]) => html`<div><dt>${name}</dt><dd>${value}</dd></div>\n`)}</dl>
${sharedNotes(items, "none", "Applies to every comparison with no plugin")}
${sharedNotes(items, "placebo", "Applies to every comparison with a placebo")}
<h3>Plugins</h3>
<ul>${pluginLinks(results)}</ul>
</section>
`;
}

/** What the notes say about the study as a whole, rather than about one plugin. */
function sharedNotes(
  items: readonly Evidence[],
  comparator: Evidence["comparator"],
  title: string,
): Html | undefined {
  const [first, ...rest] = items.filter((item) => item.comparator === comparator);
  const shared = first?.notes.filter((note) => rest.every(({ notes }) => notes.includes(note)));
  if (shared === undefined || shared.length === 0) return undefined;
  return html`<h3>${title}</h3>
<ul>${shared.map((note) => html`<li>${note}</li>\n`)}</ul>`;
}

function pluginLinks(results: readonly Result[]): Html[] {
  return [...new Set(results.map(({ facts }) => facts))].map((facts) => {
    const items = results.filter((result) => result.facts === facts).map(({ item }) => item);
    const limits = [
      ...(facts.aboutPlugin ? [] : ["not about the plugin itself"]),
      ...unique(items.flatMap(({ condition }) => condition ?? [])),
      ...caveats(items),
    ];
    return html`<li><a href="${pluginPage(facts.entry.id)}">${facts.entry.name}</a>${limits.length === 0 ? "" : ` (${limits.join(", ")})`}</li>\n`;
  });
}
