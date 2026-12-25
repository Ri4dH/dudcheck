/** HTML that is already safe to write. Only the `html` tag below makes it. */
export class Html {
  constructor(readonly text: string) {}
}

export type Content = Html | string | number | undefined | readonly Content[];

const NAMES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** For text and quoted attributes, in HTML and in SVG. */
export const escapeText = (text: string): string =>
  text.replace(/[&<>"']/g, (character) => NAMES[character] ?? "");

function toText(content: Content): string {
  if (content === undefined) return "";
  if (content instanceof Html) return content.text;
  if (typeof content === "string") return escapeText(content);
  if (typeof content === "number") return String(content);
  return content.map(toText).join("");
}

/** Escapes every value that isn't `Html` itself, so forgetting to escape isn't possible. */
export function html(parts: TemplateStringsArray, ...values: Content[]): Html {
  return new Html(parts.map((part, i) => part + toText(values[i])).join(""));
}

/** A link to another site. The schemas allow only https already; this doesn't rely on that. */
export function externalLink(url: string, text: Content = url): Html {
  if (!url.startsWith("https://") || !URL.canParse(url)) throw new Error(`Not an https link: ${url}`);
  return html`<a href="${url}">${text}</a>`;
}
