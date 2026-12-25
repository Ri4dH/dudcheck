import type { VerdictReport } from "../../src/cli/report.js";
import { replyText } from "../../src/cli/wording.js";
import { modelName } from "../../src/settings/model.js";
import { html, type Html } from "./html.js";
import type { PluginFacts } from "./facts.js";
import { badgeFile, pluginPage, SITE_URL } from "./links.js";

type Style = "title" | "verdict" | "text" | "condition" | "small";

interface Line {
  text: string;
  style: Style;
}

const FONT_SIZE: Readonly<Record<Style, number>> = {
  title: 13,
  verdict: 13,
  text: 12,
  condition: 12,
  small: 11,
};
const LINE_HEIGHT = 17;
const PADDING = 12;
const MAX_TEXT_WIDTH = 440;

/**
 * Everything the badge says, in order. A badge is an image on someone else's page, so it must make
 * sense without this site: the verdict never appears without its model, conditions and caveats.
 *
 * An `UNTESTED` entry gets a badge too, with the reason. If there were none, a badge embedded
 * before the entry changed would break or stay in a cache with its old verdict.
 */
export function badgeLines({ entry, verdicts }: PluginFacts): Line[] {
  const isTested = verdicts.some(({ model }) => model !== null);
  return [
    { text: `dudcheck: ${entry.name}`, style: "title" },
    ...verdicts.flatMap(verdictLines),
    // The address can be very long, and nobody can click on it in an image.
    ...(entry.authorReply === null
      ? []
      : [{ text: replyText("see the linked page"), style: "condition" as const }]),
    ...(isTested
      ? [{ text: "Compared with no plugin, on short standard tasks.", style: "small" as const }]
      : []),
    { text: "Unofficial, not an endorsement.", style: "small" },
  ];
}

function verdictLines(report: VerdictReport): Line[] {
  const { verdict, model, summary, conditions, caveats, runs, evidence } = report;
  const versions = evidence.map((item) => item.testedVersion ?? item.testedCommit.slice(0, 7));
  const facts = [
    ...(runs === null ? [] : [`${String(runs)} runs`]),
    `tested version ${[...new Set(versions)].join(" and ")}`,
    ...new Set(evidence.map(({ study, date }) => `${study} ${date}`)),
  ];
  return [
    { text: model === null ? verdict : `${verdict} (${modelName(model)})`, style: "verdict" },
    { text: summary, style: "text" },
    ...[...conditions, ...caveats].map((text) => ({ text, style: "condition" as const })),
    ...(evidence.length === 0 ? [] : [{ text: facts.join(", "), style: "small" as const }]),
  ];
}

/** The whole badge as one text, for people who can't see it. */
export const badgeText = (facts: PluginFacts): string =>
  badgeLines(facts)
    .map(({ text }) => text.replace(/[.:]$/, ""))
    .join(". ");

export function createBadge(facts: PluginFacts): string {
  const lines = badgeLines(facts).flatMap(({ text, style }) =>
    wrap(text, style).map((part) => ({ text: part, style })),
  );
  const widest = Math.max(...lines.map(({ text, style }) => textWidth(text, style)));
  const width = Math.ceil(widest) + 2 * PADDING;
  const height = lines.length * LINE_HEIGHT + 2 * PADDING - 4;
  const rows = lines.map(({ text, style }, i) => {
    const y = PADDING + 10 + i * LINE_HEIGHT;
    return html`<text x="${PADDING}" y="${y}" font-size="${FONT_SIZE[style]}"${attributes(style)}>${text}</text>\n`;
  });
  // One neutral look for every verdict: a green badge would look like a seal of approval.
  return html`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title" font-family="Verdana, 'DejaVu Sans', sans-serif" fill="#1f2328">
<title id="title">${badgeText(facts)}</title>
<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" fill="#ffffff" stroke="#57606a"/>
${rows}</svg>
`.text;
}

function attributes(style: Style): Html | undefined {
  switch (style) {
    case "verdict":
      return html` font-weight="700"`;
    case "condition":
      return html` font-style="italic"`;
    case "title":
    case "small":
      return html` fill="#57606a"`;
    case "text":
      return undefined;
  }
}

/**
 * SVG text neither wraps nor reports its size, so this guesses a width that is rather too large
 * than too small, for Verdana and similar wide fonts.
 */
function textWidth(text: string, style: Style): number {
  let units = 0;
  for (const character of text) {
    if (/[ijl.,:;'!|()[\] ]/.test(character)) units += 0.46;
    else if (/[mwMW%@+]/.test(character)) units += 1.08;
    else if (/[a-z0-9_-]/.test(character)) units += 0.65;
    else if (/[ -~]/.test(character)) units += 0.82;
    else units += 1.2;
  }
  return units * FONT_SIZE[style] * (style === "verdict" ? 1.12 : 1);
}

const characters = new Intl.Segmenter("en", { granularity: "grapheme" });

/** Breaks at spaces where it can. Never shortens: a cut condition would be misleading. */
function wrap(text: string, style: Style): string[] {
  const lines: string[] = [];
  let line = "";
  const fits = (more: string) => textWidth(line + more, style) <= MAX_TEXT_WIDTH;
  for (const word of text.split(/(?<= )/)) {
    if (!fits(word.trimEnd()) && line !== "") {
      lines.push(line.trimEnd());
      line = "";
    }
    if (fits(word.trimEnd())) {
      line += word;
      continue;
    }
    for (const { segment } of characters.segment(word)) {
      if (!fits(segment)) {
        lines.push(line);
        line = "";
      }
      line += segment;
    }
  }
  return [...lines, line.trimEnd()];
}

/**
 * Markdown for a README. The alternative text gives no verdict: it would stay the same when new
 * evidence changes the badge.
 */
export function embedCode({ entry }: PluginFacts): string {
  const name = entry.name.replace(/[\\`*_[\]<>!&|~#]/g, "\\$&");
  const image = `![Test evidence for ${name}, collected by dudcheck](${SITE_URL}${badgeFile(entry.id)})`;
  return `[${image}](${SITE_URL}${pluginPage(entry.id)})`;
}
