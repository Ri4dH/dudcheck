import { HOME_URL } from "../../src/cli/context.js";
import { modelName } from "../../src/settings/model.js";
import type { PluginFacts } from "./facts.js";
import { externalLink, html, type Html } from "./html.js";
import type { Page } from "./layout.js";
import { pluginPage } from "./links.js";
import { decidedBy, qualifiers, verdictTag } from "./verdicts.js";

const COMMANDS = `git clone ${HOME_URL}.git
cd dudcheck
npm ci
npm run build
npm run build-index
node dist/cli/main.js`;

export function createHomePage(plugins: readonly PluginFacts[]): Page {
  return {
    file: "index.html",
    title: "dudcheck: is your Claude Code plugin a dud?",
    description:
      "Shows what published tests found about the Claude Code plugins and skills you have installed.",
    content: html`<h1>Is your Claude Code plugin a dud?</h1>
<p class="lead">dudcheck is an open source command that reads which Claude Code plugins and skills you have installed, and shows what published tests found about each one. This site has the same evidence.</p>
<section aria-labelledby="plugins">
<h2 id="plugins">Plugins</h2>
${count(plugins)}
${table(plugins)}
</section>
<section aria-labelledby="run">
<h2 id="run">Check the plugins you have</h2>
<p>dudcheck <strong>isn’t on npm yet</strong>, so <code>npx dudcheck</code> doesn’t work today. Until it is, you can run it from its source code. You need Git and Node.js 22 or newer.</p>
<pre tabindex="0"><code>${COMMANDS}</code></pre>
<p>It downloads the evidence and compares it with your plugins on your own computer. It sends nothing about you or your plugins, and it never changes anything in Claude Code. ${externalLink(`${HOME_URL}/blob/main/cli.md`, "All commands and options")}.</p>
</section>`,
  };
}

const plural = (number: number, one: string, many: string) =>
  `${String(number)} ${number === 1 ? one : many}`;

/** An entry isn't always a plugin: a study may have tested something else in a plugin's repo. */
function count(plugins: readonly PluginFacts[]): Html {
  const isTested = ({ verdicts }: PluginFacts) => verdicts.some(({ model }) => model !== null);
  const tested = plugins.filter(isTested);
  const rest = plugins.length - tested.length;
  const studies = new Set(
    tested.flatMap(({ evidence }) =>
      evidence
        .filter(({ comparator }) => comparator === "none")
        .map(({ study }) => `${study.id} ${study.url}`),
    ),
  );
  const verdicts = tested.flatMap((facts) => facts.verdicts.map(({ verdict }) => verdict));
  const totals = [...new Set(verdicts)]
    .sort()
    .map((verdict) => `${String(verdicts.filter((other) => other === verdict).length)} ${verdict}`);

  return html`<p>${plural(tested.length, "plugin has", "plugins have")} been compared with no plugin, in <a href="studies.html">${plural(studies.size, "study", "studies")}</a>.${rest === 0 ? "" : ` ${plural(rest, "more entry has", "more entries have")} no verdict, and the table says why.`}</p>
${totals.length === 0 ? undefined : html`<p>Counting one verdict for each plugin and model: ${totals.join(", ")}. The table shows any conditions. UNCLEAR means that the tests can’t tell, not that the plugin does nothing. <a href="methodology.html">How verdicts are decided</a>.</p>`}`;
}

/** The roles keep it a table for screen readers when a narrow screen stacks the cells. */
function table(plugins: readonly PluginFacts[]): Html {
  const rows = plugins.flatMap(({ entry, verdicts }) =>
    verdicts.map((report) => {
      const sources = decidedBy(report, entry, 7);
      const model = report.model === null ? undefined : html`<p>${modelName(report.model)}</p>`;
      return html`<tr role="row">
<th scope="row" role="rowheader"><a href="${pluginPage(entry.id)}">${entry.name}</a> <span class="repo">${entry.repo}</span></th>
<td role="cell">${verdictTag(report.verdict)}</td>
<td role="cell"><p>${report.summary}</p>${qualifiers(report, entry.authorReply)}</td>
<td role="cell" class="tested">${model}${sources.length === 0 ? "Not tested" : sources.map((source) => html`<p>${source}</p>`)}</td>
</tr>
`;
    }),
  );
  return html`<table class="plugins" role="table">
<thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">Plugin</th><th scope="col" role="columnheader">Verdict</th><th scope="col" role="columnheader">What was found, compared with no plugin</th><th scope="col" role="columnheader">Tested with</th></tr></thead>
<tbody role="rowgroup">
${rows}</tbody>
</table>`;
}
