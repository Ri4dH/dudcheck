import { describe, expect, it } from "vitest";
import { externalLink, html } from "../../scripts/site/html.js";
import { fileUrl, repoFileUrl, sourceFileUrl } from "../../scripts/site/links.js";
import { renderMarkdown } from "../../scripts/site/markdown.js";
import { fileOf, indexWith, render, textOf } from "./helpers.js";

const HOSTILE = `</svg></title><script>alert(1)</script><img src=x onerror="a('b')">&amp;`;
const URL_END = `?a=1&b='><script>`;

/** Every string field that takes free text, filled with markup. */
const hostileIndex = () =>
  indexWith(
    {
      name: HOSTILE,
      homepage: `https://example.com/${URL_END}`,
      authorReply: { text: HOSTILE, url: `https://example.com/reply${URL_END}`, date: "2030-01-01" },
      notTested: { pluginNames: [HOSTILE], repos: ["dietrichgebert/ponytail"], reason: HOSTILE },
    },
    (["none", "placebo"] as const).map((comparator) => ({
      comparator,
      condition: HOSTILE,
      notes: [HOSTILE],
      subject: { version: HOSTILE },
      setup: { agent: HOSTILE, agentVersion: HOSTILE, effort: HOSTILE },
      study: {
        title: HOSTILE,
        license: HOSTILE,
        sourceFile: HOSTILE,
        url: `https://example.com/study${URL_END}`,
        archiveUrl: `https://example.com/archive${URL_END}`,
      },
    })),
  );

describe("hostile text in the index", () => {
  const correction = {
    date: "2030-01-01",
    pluginIds: ["a--b"],
    wrong: HOSTILE,
    changed: HOSTILE,
    url: `https://example.com/${URL_END}`,
  };
  const files = render(hostileIndex(), { corrections: [correction] });
  const generated = [...files].filter(([file]) => /\.html$|^badges\//.test(file));

  it.each(generated)("stays text in %s", (_file, content) => {
    expect(content).not.toMatch(/<script|<img src=x|<\/svg>(?!\s*$)/);
    // Each tag is well formed: a name, then quoted attributes only.
    const tags = content.match(/<[^>]*>/g) ?? [];
    const isTag = /^<(?:!doctype html|\/?[a-z][a-z0-9]*(?:\s+[a-zA-Z:-]+="[^"<>]*")*\s*\/?)>$/;
    expect(tags.filter((tag) => !isTag.test(tag))).toEqual([]);
    expect(content.replace(/&(?:amp|lt|gt|quot|#39);/g, "")).not.toContain("&");
  });

  it("is still readable", () => {
    expect(textOf(fileOf(files, "plugins/dietrichgebert--ponytail.html"))).toContain(HOSTILE);
    expect(textOf(fileOf(files, "corrections.html"))).toContain(HOSTILE);
  });
});

describe("links", () => {
  it.each(["http://example.com", "javascript:alert(1)", "https://", "//example.com"])(
    "refuses %s",
    (url) => {
      expect(() => externalLink(url)).toThrow(/Not an https link/);
    },
  );

  it("doesn't link to a source file with a path that leaves the repo", () => {
    const url = "https://github.com/a/b";
    const sourceCommit = "a".repeat(40);
    expect(sourceFileUrl({ url, sourceCommit, sourceFile: "x/y z#.json" })).toBe(
      `${url}/blob/${sourceCommit}/x/y%20z%23.json`,
    );
    expect(sourceFileUrl({ url, sourceCommit, sourceFile: "../../c" })).toBeUndefined();
    expect(sourceFileUrl({ url: `${url}?x`, sourceCommit, sourceFile: "x" })).toBeUndefined();
    expect(fileUrl(url, "main", "/etc")).toBeUndefined();
  });
});

describe("html", () => {
  it("escapes values, but not other html", () => {
    expect(html`<b title="${`"'`}">${["<", html`<i>${1}</i>`, undefined]}</b>`.text).toBe(
      '<b title="&quot;&#39;">&lt;<i>1</i></b>',
    );
  });
});

describe("renderMarkdown", () => {
  const convert = (source: string) => renderMarkdown(source, repoFileUrl).text.trim();

  it.each([
    ["## A *b* `c`", '<h2 id="a-b-c">A <em>b</em> <code>c</code></h2>'],
    ["one\ntwo **three `4`**", "<p>one\ntwo <strong>three <code>4</code></strong></p>"],
    ["`**a** <b>`", "<p><code>**a** &lt;b&gt;</code></p>"],
    ["2 * 3 * 4 and \\*x\\*", "<p>2 * 3 * 4 and *x*</p>"],
    ["> quote\n> more", "<blockquote><p>quote\nmore</p>\n</blockquote>"],
    ["- a\n- b\n  more\n\nend", "<ul>\n<li>a</li>\n<li>b\nmore</li>\n</ul>\n<p>end</p>"],
    ["3. a\n   - b\n4. c", '<ol start="3">\n<li><p>a</p>\n<ul>\n<li>b</li>\n</ul>\n</li>\n<li>c</li>\n</ol>'],
    ["```ts\n<a>\n\n**b**\n```", '<pre tabindex="0"><code>&lt;a&gt;\n\n**b**</code></pre>'],
    ["<script>x</script>", "<p>&lt;script&gt;x&lt;/script&gt;</p>"],
    ["[a](https://b.example/?c&d)", '<p><a href="https://b.example/?c&amp;d">a</a></p>'],
    ["<https://b.example>", '<p><a href="https://b.example">https://b.example</a></p>'],
    ["[a](#b)", '<p><a href="#b">a</a></p>'],
    [
      "[a](data-format.md#x)",
      '<p><a href="https://github.com/Ri4dH/dudcheck/blob/main/data-format.md#x">a</a></p>',
    ],
  ])("renders %j", (source, expected) => {
    expect(convert(source)).toBe(expected);
  });

  it.each(["http://b.example", "javascript:x", "//b.example", "../b.md", "data:text/html,x", "/b"])(
    "leaves out a link to %s",
    (href) => {
      expect(convert(`[a](${href})`)).toBe("<p>a</p>");
    },
  );

  it("renders tables, also with a | inside a cell", () => {
    const table = convert("| A | B |\n|---|:-:|\n| `a|b` | c \\| **d** |");
    expect(table).toContain('<th scope="col">A</th><th scope="col">B</th>');
    expect(table).toContain("<td><code>a|b</code></td><td>c | <strong>d</strong></td>");
  });

  it("gives equal headings different ids", () => {
    expect(convert("# A\n# A")).toBe('<h1 id="a">A</h1>\n<h1 id="a-1">A</h1>');
  });
});
