import { externalLink, html, type Content, type Html } from "./html.js";

/** Turns a relative link into an https address. `undefined` leaves the text without a link. */
export type ResolveLink = (href: string) => string | undefined;

/**
 * Renders the part of Markdown that the specs use: headings, paragraphs, lists, tables, quotes,
 * fenced code, bold, italic, code and links. Everything else, including HTML, shows up as text.
 */
export function renderMarkdown(source: string, resolveLink: ResolveLink): Html {
  const used = new Map<string, number>();
  const context: Context = {
    resolveLink,
    headingId(text) {
      const id = text.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, "").trim().replace(/\s+/g, "-");
      const count = used.get(id) ?? 0;
      used.set(id, count + 1);
      return count === 0 ? id : `${id}-${String(count)}`;
    },
  };
  return html`${blocks(source.replace(/\r\n?/g, "\n").split("\n"), context)}`;
}

interface Context {
  resolveLink: ResolveLink;
  headingId: (text: string) => string;
}

const FENCE = /^```/;
const HEADING = /^(#{1,6})\s+(.*)$/;
const QUOTE = /^>\s?/;
const LIST_ITEM = /^((?:[-*]|(\d{1,9})\.)\s+)(.*)$/;
const TABLE_RULE = /^\|(?:\s*:?-+:?\s*\|)+\s*$/;

const isTable = (lines: readonly string[], i: number) =>
  (lines[i] ?? "").startsWith("|") && TABLE_RULE.test(lines[i + 1] ?? "");

const startsBlock = (lines: readonly string[], i: number) =>
  [FENCE, HEADING, QUOTE, LIST_ITEM].some((rule) => rule.test(lines[i] ?? "")) || isTable(lines, i);

function blocks(lines: readonly string[], context: Context): Html[] {
  const output: Html[] = [];
  let i = 0;
  /** Takes lines for as long as the test holds. */
  const take = (test: (line: string, i: number) => boolean) => {
    const start = i;
    while (i < lines.length && test(lines[i] ?? "", i)) i++;
    return lines.slice(start, i);
  };

  while (i < lines.length) {
    const line = lines[i] ?? "";
    const heading = HEADING.exec(line);
    if (line.trim() === "") {
      i++;
    } else if (FENCE.test(line)) {
      i++;
      const code = take((next) => !FENCE.test(next)).join("\n");
      i++;
      output.push(html`<pre tabindex="0"><code>${code}</code></pre>\n`);
    } else if (heading) {
      i++;
      output.push(renderHeading(heading[1]?.length ?? 1, heading[2] ?? "", context));
    } else if (isTable(lines, i)) {
      output.push(renderTable(take((next) => next.startsWith("|")), context));
    } else if (QUOTE.test(line)) {
      const quoted = take((next) => QUOTE.test(next)).map((next) => next.replace(QUOTE, ""));
      output.push(html`<blockquote>${blocks(quoted, context)}</blockquote>\n`);
    } else if (LIST_ITEM.test(line)) {
      const isOrdered = LIST_ITEM.exec(line)?.[2] !== undefined;
      const list = take(
        (next, at) =>
          (LIST_ITEM.test(next) && (LIST_ITEM.exec(next)?.[2] !== undefined) === isOrdered) ||
          /^\s+\S/.test(next) ||
          // A blank line only continues the list if more of it follows.
          (next.trim() === "" && /^\s+\S/.test(lines[at + 1] ?? "")),
      );
      output.push(renderList(list, isOrdered, context));
    } else {
      const start = i;
      const text = take((_, at) => at === start || (lines[at]?.trim() !== "" && !startsBlock(lines, at)));
      output.push(html`<p>${inline(text.map((next) => next.trim()).join("\n"), context)}</p>\n`);
    }
  }
  return output;
}

function renderHeading(level: number, text: string, context: Context): Html {
  const id = context.headingId(text);
  const content = inline(text, context);
  switch (level) {
    case 1:
      return html`<h1 id="${id}">${content}</h1>\n`;
    case 2:
      return html`<h2 id="${id}">${content}</h2>\n`;
    case 3:
      return html`<h3 id="${id}">${content}</h3>\n`;
    default:
      return html`<h4 id="${id}">${content}</h4>\n`;
  }
}

function renderList(lines: readonly string[], isOrdered: boolean, context: Context): Html {
  const items: string[][] = [];
  let indent = 0;
  let start = "1";
  for (const line of lines) {
    const [, marker = "", number, rest = ""] = LIST_ITEM.exec(line) ?? [];
    if (marker !== "") {
      if (items.length === 0) start = number ?? "1";
      indent = marker.length;
      items.push([rest]);
    } else {
      const spaces = line.length - line.trimStart().length;
      items.at(-1)?.push(line.slice(Math.min(indent, spaces)));
    }
  }
  const content = items.map((item) => {
    // A simple item has no paragraph around its text.
    const isSimple = item.every((line, i) => line.trim() !== "" && (i === 0 || !startsBlock(item, i)));
    return html`<li>${isSimple ? inline(item.join("\n"), context) : blocks(item, context)}</li>\n`;
  });
  return isOrdered
    ? html`<ol start="${start}">\n${content}</ol>\n`
    : html`<ul>\n${content}</ul>\n`;
}

function renderTable(lines: readonly string[], context: Context): Html {
  const cells = (line: string) =>
    // A "|" inside code or after a backslash doesn't end the cell.
    (line.trim().slice(1).match(/(?:`[^`]*`|\\.|[^|])*\|/g) ?? []).map((cell) =>
      inline(cell.slice(0, -1).trim().replaceAll("\\|", "|"), context),
    );
  const [head = "", , ...body] = lines;
  const headings = cells(head).map((cell) => html`<th scope="col">${cell}</th>`);
  const rows = body.map(
    (line) => html`<tr>${cells(line).map((cell) => html`<td>${cell}</td>`)}</tr>\n`,
  );
  return html`<div class="scroll" role="region" aria-label="Table" tabindex="0"><table>
<thead><tr>${headings}</tr></thead>
<tbody>
${rows}</tbody>
</table></div>
`;
}

const INLINE =
  /(`+)(.+?)\1|\*\*(.+?)\*\*|(?<![*\w])\*(?![\s*])([^*]+)\*(?!\w)|\[([^\]]+)\]\(([^()\s]+)\)|<(https:\/\/[^\s<>]+)>|\\([\\`*_[\]()|<>#-])/gs;

function inline(text: string, context: Context): Content[] {
  const output: Content[] = [];
  let end = 0;
  for (const match of text.matchAll(INLINE)) {
    const [whole, , code, bold, italic, label, href, address, escaped] = match;
    output.push(text.slice(end, match.index));
    end = match.index + whole.length;
    if (code !== undefined) output.push(html`<code>${code}</code>`);
    else if (bold !== undefined) output.push(html`<strong>${inline(bold, context)}</strong>`);
    else if (italic !== undefined) output.push(html`<em>${inline(italic, context)}</em>`);
    else if (label !== undefined) output.push(link(href ?? "", inline(label, context), context));
    else if (address !== undefined) output.push(link(address, address, context));
    else output.push(escaped);
  }
  output.push(text.slice(end));
  return output;
}

function link(href: string, label: Content, { resolveLink }: Context): Content {
  if (/^#[\p{L}\p{N}_-]+$/u.test(href)) return html`<a href="${href}">${label}</a>`;
  const isRelative = !/^[a-z][a-z0-9+.-]*:|^\/\//i.test(href);
  const url = isRelative ? resolveLink(href) : href;
  return url?.startsWith("https://") === true && URL.canParse(url) ? externalLink(url, label) : label;
}
