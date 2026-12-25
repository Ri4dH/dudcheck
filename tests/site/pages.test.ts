import { posix } from "node:path";
import { describe, expect, it } from "vitest";
import { collectFacts } from "../../scripts/site/facts.js";
import { INDEX_URL } from "../../src/evidence/index-store.js";
import { indexSchema, type EvidenceIndex } from "../../src/evidence/schemas.js";
import { modelName } from "../../src/settings/model.js";
import { formatJson } from "../../scripts/lib/json-file.js";
import { realIndex, runCli } from "../cli/helpers.js";
import { fakeHome } from "../discovery/helpers.js";
import { fileOf, indexWith, PLUGIN_ID, readRepo, render, SCENARIOS, textOf, unescape } from "./helpers.js";

const REPLY = {
  text: "We disagree with this.",
  url: "https://example.com/reply",
  date: "2030-02-03",
};
const INDEXES: [string, EvidenceIndex][] = [
  ["the real data", realIndex()],
  ...Object.entries(SCENARIOS).flatMap(([name, { changes }]): [string, EvidenceIndex][] => [
    [name, indexWith({ authorReply: REPLY }, changes)],
    [
      `${name}, for something else in the repo`,
      indexWith(
        {
          pluginNames: [],
          notTested: {
            pluginNames: ["ponytail"],
            repos: ["dietrichgebert/ponytail"],
            reason: "The study tested a script.",
          },
        },
        changes,
      ),
    ],
  ]),
];

const attributes = (markup: string, name: string) =>
  [...markup.matchAll(new RegExp(`\\s${name}="([^"]*)"`, "g"))].map(([, value]) => unescape(value ?? ""));

describe.each(INDEXES)("the site for %s", (_name, index) => {
  const files = render(index);
  const pages = [...files].filter(([file]) => file.endsWith(".html"));
  const plugins = collectFacts(index);

  it("shows each verdict with its model, summary, conditions, caveats and reply", () => {
    const home = fileOf(files, "index.html");
    const rows = [...home.matchAll(/<tr role="row">\n[^]*?<\/tr>/g)].map(([row]) => textOf(row));
    expect(rows).toHaveLength(plugins.flatMap(({ verdicts }) => verdicts).length);
    for (const { entry, verdicts } of plugins) {
      const page = textOf(fileOf(files, `plugins/${entry.id}.html`));
      for (const report of verdicts) {
        const expected = [
          report.verdict,
          report.summary,
          ...(report.model === null ? [] : [modelName(report.model)]),
          ...report.conditions,
          ...report.caveats,
          ...report.evidence.flatMap(({ date, study, testedCommit, testedVersion }) => [
            date,
            study,
            testedCommit.slice(0, 7),
            ...(testedVersion === null ? [] : [`version ${testedVersion}`]),
          ]),
          ...(entry.authorReply === null ? [] : [entry.authorReply.url]),
        ];
        const row = rows.find(
          (text) =>
            text.startsWith(`${entry.name} ${entry.repo}`) &&
            (report.model === null || text.includes(modelName(report.model))),
        );
        for (const text of expected) {
          expect(page).toContain(text);
          expect(row).toContain(text);
        }
      }
      if (entry.authorReply !== null) expect(page).toContain(entry.authorReply.text);
    }
  });

  it("gives every fact that `dudcheck show` gives", async () => {
    for (const { entry } of plugins) {
      const markup = fileOf(files, `plugins/${entry.id}.html`);
      const page = [textOf(markup).replaceAll("’", "'"), ...attributes(markup, "href")].join(" ");
      const { stdout } = await runCli(fakeHome(), ["show", entry.id], { index });
      const lines = stdout.split("\n").map((line) => line.trim()).filter(Boolean).slice(1);
      for (const line of lines) {
        // Field names and verdicts are followed by two spaces or more.
        for (const part of line.replace(/^- /, "").split(/ {2,}/)) {
          // The page orders these words differently, or puts them in a heading.
          const text = part
            .replace(/ \((?:Claude [^()]*|some-other-model)\)$/, "")
            .replace("placebo, neutral", "placebo Neutral")
            .replace(/^Author's reply, /, "");
          expect(page).toContain(text);
        }
      }
    }
  });

  it("links only to https addresses and to files that exist", () => {
    for (const [file, content] of pages) {
      const ids = attributes(content, "id");
      expect(new Set(ids).size).toBe(ids.length);
      for (const url of [...attributes(content, "href"), ...attributes(content, "src")]) {
        if (url.startsWith("https://")) continue;
        expect(url).not.toMatch(/^(?:[a-z][a-z0-9+.-]*:|\/)/i);
        const [target = "", anchor] = url.split("#");
        const resolved = target === "" ? file : posix.join(posix.dirname(file), target);
        expect([...files.keys()]).toContain(resolved);
        if (anchor !== undefined) expect(attributes(fileOf(files, resolved), "id")).toContain(anchor);
      }
    }
  });

  it("states the limits on every page, and loads nothing from elsewhere", () => {
    for (const [, content] of pages) {
      const text = textOf(content);
      expect(text).toContain("short standard tasks, not long sessions on your own code");
      expect(text).toMatch(/planning, safety, style or a niche domain may help in ways/);
      expect(text).toContain("Unofficial, not affiliated with Anthropic");
      expect(content).toContain(`content="default-src &#39;none&#39;; style-src &#39;self&#39;;`);
      expect(content).not.toMatch(/<script|<iframe|<form|\sstyle=|\son[a-z]+=|<style/i);
      expect(attributes(content, "src").filter((url) => url.startsWith("https:"))).toEqual([]);
      expect(content.match(/<h1/g)).toHaveLength(1);
    }
  });
});

describe("the site", () => {
  it("has the index at the address the command downloads", () => {
    const index = realIndex();
    const files = render(index);
    const path = new URL(INDEX_URL).pathname.replace("/dudcheck/", "");
    expect(fileOf(files, path)).toBe(formatJson(index));
    expect(indexSchema.parse(JSON.parse(fileOf(files, path)))).toEqual(index);
    expect(files.has(".nojekyll")).toBe(true);
  });

  it("is the same every time", () => {
    expect([...render()]).toEqual([...render()]);
  });

  it("keeps placebo comparisons apart from the verdict", () => {
    const page = fileOf(render(), "plugins/dietrichgebert--ponytail.html");
    const [before = "", after = ""] = page.split('<h2 id="placebo">');
    expect(before).not.toMatch(/a placebo<\/h|with the placebo/);
    expect(textOf(after)).toContain("This doesn’t decide the verdict");
    expect(after.split("</section>")[0]).not.toContain("class=\"verdict");
  });

  it("marks evidence that isn't about the plugin", () => {
    const page = textOf(fileOf(render(), "plugins/multica-ai--andrej-karpathy-skills.html"));
    expect(page).toMatch(/Verdict UNTESTED The study tested the repo's CLAUDE.md, not the plugin\./);
    expect(page).toContain("The evidence below is not about the plugin.");
    expect(page).not.toMatch(/UNCLEAR|Compared with no plugin/);
  });

  it("says on the studies page what skill-placebo's main result is", () => {
    const page = textOf(fileOf(render(), "studies.html"));
    expect(page).toContain("the study's main comparison is with a placebo");
    expect(page).toContain("Intervals aren't adjusted for testing nine skills");
    expect(page).toContain("MIT");
    expect(page).toContain("independent study");
  });

  it("says when a study has no license", () => {
    const { changes } = SCENARIOS["no source commit"] ?? { changes: [] };
    const page = textOf(fileOf(render(indexWith({}, changes)), "studies.html"));
    expect(page).toContain("none found, so we cite the numbers and copy no files");
    expect(page).toContain("study by the plugin's author");
  });

  it("doesn't say that npx works today", () => {
    expect(textOf(fileOf(render(), "index.html"))).toContain(
      "isn’t on npm yet, so npx dudcheck doesn’t work today",
    );
  });

  it("generates the methodology from the repo's file", () => {
    const page = textOf(fileOf(render(), "methodology.html"));
    expect(page).toContain("some verdicts will be wrong by chance");
    const words = (text: string) => text.replace(/\]\([^)]*\)/g, " ").match(/[\p{L}\p{N}]+/gu) ?? [];
    const shown = new Set(words(page));
    expect(words(readRepo("methodology.md")).filter((word) => !shown.has(word))).toEqual([]);
  });

  it("works without any plugins", () => {
    const index = { ...indexWith({}, []), plugins: [] };
    expect(textOf(fileOf(render(index), "index.html"))).toContain("0 plugins have been compared");
  });

  it("puts nothing about one plugin on another's page", () => {
    const files = render(realIndex());
    expect(fileOf(files, `plugins/${PLUGIN_ID}.html`)).not.toContain("caveman");
  });
});
