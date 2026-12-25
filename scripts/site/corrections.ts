import { z } from "zod";
import { ISSUES_URL } from "../../src/cli/context.js";
import { evidenceFileSchema, pluginFileSchema } from "../../src/evidence/schemas.js";
import { parseJson } from "../lib/json-file.js";
import type { PluginFacts } from "./facts.js";
import { externalLink, html, type Html } from "./html.js";
import type { Page } from "./layout.js";
import { pluginPage } from "./links.js";

const text = evidenceFileSchema.shape.notes.element;

/** `site/corrections.json`. Add new entries anywhere: the page sorts them by date. */
const correctionsSchema = z.strictObject({
  schemaVersion: z.literal(1),
  corrections: z.array(
    z.strictObject({
      date: z.iso.date(),
      /** Entries it affects. Empty if it affects none, or the whole site */
      pluginIds: z.array(pluginFileSchema.shape.id),
      wrong: text,
      changed: text,
      /** The issue or pull request */
      url: pluginFileSchema.shape.homepage,
    }),
  ),
});

export type Correction = z.infer<typeof correctionsSchema>["corrections"][number];

export function parseCorrections(bytes: Uint8Array): Correction[] {
  const result = correctionsSchema.safeParse(parseJson(bytes));
  if (!result.success) {
    throw new Error(`site/corrections.json has problems:\n${z.prettifyError(result.error)}`);
  }
  return result.data.corrections;
}

export function createCorrectionsPage(
  corrections: readonly Correction[],
  plugins: readonly PluginFacts[],
): Page {
  const sorted = [...corrections].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return {
    file: "corrections.html",
    title: "Corrections | dudcheck",
    description: "Every confirmed error in dudcheck’s evidence, and what was changed.",
    content: html`<h1>Corrections</h1>
<p class="lead">Confirmed errors are corrected quickly, and every correction is listed here. Each entry says what was wrong and what changed. Entries are about results, never about people.</p>
${sorted.length === 0 ? html`<p><strong>No corrections yet.</strong></p>` : sorted.map((item) => correction(item, plugins))}
<p>Found an error? ${externalLink(ISSUES_URL, "Report it")}. If you maintain a plugin listed here, you can also send a reply, which is shown next to its verdict.</p>`,
  };
}

function correction(item: Correction, plugins: readonly PluginFacts[]): Html {
  const names = item.pluginIds.map((id) => {
    const facts = plugins.find(({ entry }) => entry.id === id);
    // The entry may have been removed since.
    const name = facts ? html`<a href="${pluginPage(id)}">${facts.entry.name}</a>` : id;
    return html`<li>${name}</li>`;
  });
  return html`<article>
<h2><time datetime="${item.date}">${item.date}</time></h2>
${names.length === 0 ? undefined : html`<ul>${names}</ul>`}
<p><strong>What was wrong:</strong> ${item.wrong}</p>
<p><strong>What changed:</strong> ${item.changed}</p>
<p>${externalLink(item.url)}</p>
</article>
`;
}
