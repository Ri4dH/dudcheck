import { ISSUES_URL } from "../../src/cli/context.js";
import type { VerdictReport } from "../../src/cli/report.js";
import type { PluginEntry } from "../../src/evidence/schemas.js";
import { modelName } from "../../src/settings/model.js";
import { badgeText, embedCode } from "./badge.js";
import { evidenceSections } from "./evidence.js";
import type { PluginFacts } from "./facts.js";
import { externalLink, html, type Html } from "./html.js";
import type { Page } from "./layout.js";
import { badgeFile, pluginPage } from "./links.js";
import { decidedBy, qualifiers, verdictTag } from "./verdicts.js";

export function createPluginPage(facts: PluginFacts): Page {
  const { entry, aboutPlugin, verdicts } = facts;
  const others = aboutPlugin ? entry.notTested?.reason : undefined;
  return {
    file: pluginPage(entry.id),
    title: `${entry.name}: test evidence | dudcheck`,
    description: `What published tests found about ${entry.name} (${entry.repo}) for Claude Code.`,
    content: html`<h1>${entry.name}</h1>
<p class="lead">${externalLink(entry.homepage, entry.repo)}</p>
<section aria-labelledby="verdict">
<h2 id="verdict">${verdicts.length === 1 ? "Verdict" : "Verdicts, one per model"}</h2>
${verdicts.map((report) => verdictBlock(report, entry))}
${reply(entry)}
${others === undefined ? undefined : html`<p>Other plugins in this repo: ${others}</p>`}
<p class="aside">A verdict compares the plugin with no plugin. <a href="../methodology.html">How verdicts are decided</a>.</p>
</section>
${evidenceSections(facts)}
${badgeSection(facts)}
<section aria-labelledby="error">
<h2 id="error">Something wrong?</h2>
<p>${externalLink(ISSUES_URL, "Report an error on this page")}. If you maintain ${entry.name}, you can send a reply the same way, and it will be shown next to the verdict.</p>
</section>`,
  };
}

function verdictBlock(report: VerdictReport, entry: PluginEntry): Html {
  const { verdict, model, summary } = report;
  const sources = decidedBy(report, entry);
  return html`<div class="result">
<p>${verdictTag(verdict)}${model === null ? undefined : html` with ${modelName(model)}`}</p>
<p class="finding">${summary}</p>
${qualifiers(report)}
${sources.length === 0 ? undefined : html`<ul class="sources">${sources.map((source) => html`<li>${source}</li>`)}</ul>`}
</div>
`;
}

function reply({ authorReply }: PluginEntry): Html | undefined {
  if (authorReply === null) return undefined;
  const { text, url, date } = authorReply;
  return html`<h3>Author’s reply, <time datetime="${date}">${date}</time></h3>
<blockquote><p>${text}</p></blockquote>
<p>${externalLink(url)}</p>`;
}

function badgeSection(facts: PluginFacts): Html {
  return html`<section aria-labelledby="badge">
<h2 id="badge">Badge</h2>
<p><img src="../${badgeFile(facts.entry.id)}" alt="${badgeText(facts)}"></p>
<p>To show it in a README, copy this Markdown. The badge changes when the evidence does, and links to this page.</p>
<pre class="wrap"><code>${embedCode(facts)}</code></pre>
</section>`;
}
