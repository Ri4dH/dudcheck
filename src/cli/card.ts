import type { EvidenceIndex } from "../evidence/schemas.js";
import { modelName } from "../settings/model.js";
import type { Verdict } from "../verdict/combine.js";
import { HOME_URL } from "./context.js";
import type { ScanReport, VerdictReport } from "./report.js";
import { replyText } from "./wording.js";

const WIDTH = 800;
const MARGIN = 32;
const TEXT_X = 190;
const MAX_TEXT = 84;

// Dark enough to read on the white background.
const COLOUR: Readonly<Record<Verdict, string>> = {
  HURTS: "#b42318",
  "COSTS MORE": "#8a5300",
  MIXED: "#7a2e9e",
  CONFLICTING: "#7a2e9e",
  DUD: "#8a5300",
  HELPS: "#1a7f37",
  UNCLEAR: "#0b6377",
  UNTESTED: "#57606a",
};

const escape = (text: string) =>
  text.replace(/[&<>"']/g, (character) => {
    const names: Record<string, string> = { "&": "amp", "<": "lt", ">": "gt", '"': "quot" };
    return `&${names[character] ?? "#39"};`;
  });

/** SVG text doesn't wrap by itself. Never shortens: a cut condition would be misleading. */
function wrap(text: string): string[] {
  const lines: string[] = [];
  let rest = text;
  while (rest.length > MAX_TEXT) {
    const space = rest.lastIndexOf(" ", MAX_TEXT);
    const end = space > 0 ? space : MAX_TEXT;
    lines.push(rest.slice(0, end));
    rest = rest.slice(end).trimStart();
  }
  return [...lines, rest];
}

/**
 * A summary to share, as SVG. It holds only plugins from the public database that have evidence.
 * It never shows how many others there are, where a plugin is installed or whether it is disabled.
 */
export function createCard({ plugins }: ScanReport, index: EvidenceIndex): string | undefined {
  // The same plugin can be installed twice.
  const rows = new Map<string, { name: string; item: VerdictReport; reply: string[] }>();
  for (const { pluginId, verdicts, authorReply } of plugins) {
    const reply = authorReply === null ? [] : [replyText(authorReply.url)];
    // The name in the database, as a marketplace can list a plugin under a private name.
    const name = index.plugins.find(({ id }) => id === pluginId)?.name;
    for (const item of verdicts) {
      if (name !== undefined && item.model !== null) {
        rows.set(`${pluginId ?? ""} ${item.model}`, { name, item, reply });
      }
    }
  }
  if (rows.size === 0) return undefined;

  const parts: string[] = [];
  let y = 84;
  const text = (x: number, content: string, attributes = "") =>
    parts.push(`<text x="${String(x)}" y="${String(y)}"${attributes}>${content}</text>`);
  const paragraph = (content: string, attributes = "") => {
    for (const line of wrap(content)) {
      y += 21;
      text(TEXT_X, escape(line), attributes);
    }
  };
  const small = ' font-size="13" fill="#57606a"';

  for (const { name, item, reply } of rows.values()) {
    y += 14;
    text(MARGIN, escape(item.verdict), ` font-weight="700" fill="${COLOUR[item.verdict]}"`);
    text(TEXT_X, escape(name), ' font-weight="700"');
    paragraph(item.summary);
    for (const line of [...item.conditions, ...item.caveats, ...reply]) {
      paragraph(line, ' font-style="italic"');
    }
    paragraph(facts(item), small);
    y += 20;
  }

  y += 14;
  text(MARGIN, "Compared with no plugin, on short standard tasks. Your version can differ.", small);
  const sources = [...rows.values()].flatMap(({ item }) => item.evidence);
  for (const [url, study] of new Map(sources.map((source) => [source.url, source.study]))) {
    for (const line of wrap(`Source: ${study}: ${url}`)) {
      y += 19;
      text(MARGIN, `<a href="${escape(url)}">${escape(line)}</a>`, small);
    }
  }
  y += 19;
  text(MARGIN, `Unofficial. Not affiliated with Anthropic. <a href="${HOME_URL}">${HOME_URL}</a>`, small);

  const height = String(y + 24);
  const width = String(WIDTH);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" ` +
      `viewBox="0 0 ${width} ${height}" font-family="system-ui, sans-serif" font-size="15" ` +
      'fill="#1f2328" role="img" aria-label="dudcheck results">',
    `<rect width="${width}" height="${height}" fill="#ffffff"/>`,
    `<text x="${String(MARGIN)}" y="50" font-size="22" font-weight="700">What the evidence says about my Claude Code plugins</text>`,
    ...parts,
    "</svg>",
    "",
  ].join("\n");
}

/** "Claude Opus 5.5, 30 runs, version 4.10.0, skill-placebo 2026-09-30" */
function facts({ model, runs, evidence }: VerdictReport): string {
  const versions = [...new Set(evidence.map((item) => item.testedVersion ?? item.testedCommit.slice(0, 7)))];
  const studies = evidence.map(({ study, date }) => `${study} ${date}`);
  return [
    modelName(model ?? ""),
    ...(runs === null ? [] : [`${String(runs)} runs`]),
    `tested version ${versions.join(" and ")}`,
    ...studies,
  ].join(", ");
}
