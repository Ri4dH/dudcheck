import { HOME_URL, ISSUES_URL } from "../../src/cli/context.js";
import type { EvidenceIndex } from "../../src/evidence/schemas.js";
import { externalLink, html, type Content, type Html } from "./html.js";
import { INDEX_FILE } from "./links.js";

export interface Page {
  /** Path in the site, such as "plugins/a--b.html" */
  file: string;
  title: string;
  description: string;
  content: Content;
}

const SECTIONS = [
  ["index.html", "Plugins"],
  ["methodology.html", "Methodology"],
  ["studies.html", "Studies"],
  ["corrections.html", "Corrections"],
] as const;

/** Only our own stylesheet and images. No scripts, forms, frames, fonts or other sites. */
const POLICY =
  "default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'";

/** Every internal link is relative, so the site works in any folder. */
export const rootOf = (file: string) => "../".repeat(file.split("/").length - 1);

export function renderPage(page: Page, index: EvidenceIndex): string {
  const root = rootOf(page.file);
  const links = SECTIONS.map(([file, name]) => {
    const current = file === page.file ? html` aria-current="page"` : undefined;
    return html`<li><a href="${root}${file}"${current}>${name}</a></li>\n`;
  });
  return html`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${POLICY}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta name="color-scheme" content="light dark">
<meta name="description" content="${page.description}">
<title>${page.title}</title>
<link rel="icon" href="${root}favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${root}style.css">
</head>
<body>
<a class="skip" href="#content">Skip to the content</a>
<header class="top">
<a class="brand" href="${root}index.html">dudcheck</a>
<nav aria-label="Site"><ul>
${links}<li>${externalLink(HOME_URL, "GitHub")}</li>
</ul></nav>
</header>
<main id="content">
${page.content}
${limits()}
</main>
${footer(index, root)}
</body>
</html>
`.text;
}

function limits(): Html {
  return html`<aside class="limits" aria-labelledby="limits">
<h2 id="limits">What these results can’t tell you</h2>
<p>These are short standard tasks, not long sessions on your own code. Plugins for planning, safety, style or a niche domain may help in ways these tasks don’t measure.</p>
</aside>`;
}

function footer(index: EvidenceIndex, root: string): Html {
  const { dataCommit, generatedAt } = index;
  return html`<footer>
<p><strong>Unofficial, not affiliated with Anthropic.</strong> Being listed here is neither an endorsement nor a security review.</p>
<p>Something wrong? ${externalLink(ISSUES_URL, "Report an error")}.</p>
<p>Evidence as of ${generatedAt.slice(0, 10)}, ${externalLink(`${HOME_URL}/commit/${dataCommit}`, `data commit ${dataCommit.slice(0, 7)}`)}. Download <a href="${root}${INDEX_FILE}">all of it as JSON</a>.</p>
</footer>`;
}
