import type { EvidenceIndex } from "../../src/evidence/schemas.js";
import { formatJson } from "../lib/json-file.js";
import { createBadge } from "./badge.js";
import { createCorrectionsPage, type Correction } from "./corrections.js";
import { collectFacts } from "./facts.js";
import { createHomePage } from "./home-page.js";
import { html } from "./html.js";
import { renderPage } from "./layout.js";
import { badgeFile, INDEX_FILE, repoFileUrl } from "./links.js";
import { renderMarkdown } from "./markdown.js";
import { createPluginPage } from "./plugin-page.js";
import { createStudiesPage, NOTICE_FILE } from "./studies-page.js";

export interface SiteInput {
  index: EvidenceIndex;
  corrections: readonly Correction[];
  /** The text of `methodology.md` */
  methodology: string;
  /** The text of `data/evidence/NOTICE.md` */
  notice: string;
  /** Files copied as they are, by name */
  assets: Readonly<Record<string, string>>;
}

/** Every file of the site, by its path. The same input always gives the same files. */
export function renderSite(input: SiteInput): Map<string, string> {
  const { index, corrections, methodology, notice, assets } = input;
  const plugins = collectFacts(index);
  const pages = [
    createHomePage(plugins),
    {
      file: "methodology.html",
      title: "Methodology | dudcheck",
      description: "How dudcheck turns published test results into verdicts, and the limits of that.",
      content: html`<div class="prose">${renderMarkdown(methodology, repoFileUrl)}</div>`,
    },
    createStudiesPage(plugins),
    createCorrectionsPage(corrections, plugins),
    ...plugins.map(createPluginPage),
  ];
  return new Map([
    [INDEX_FILE, formatJson(index)],
    // Tells GitHub Pages to publish the files as they are.
    [".nojekyll", ""],
    [NOTICE_FILE, notice],
    ...Object.entries(assets),
    ...pages.map((page) => [page.file, renderPage(page, index)] as const),
    ...plugins.map((facts) => [badgeFile(facts.entry.id), createBadge(facts)] as const),
  ]);
}
