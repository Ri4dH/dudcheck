import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { writeIndex } from "../../scripts/lib/build-index.js";
import { buildSite, outputPath, writeSite } from "../../scripts/site/build.js";
import { createCorrectionsPage, parseCorrections } from "../../scripts/site/corrections.js";
import { collectFacts } from "../../scripts/site/facts.js";
import { html } from "../../scripts/site/html.js";
import { linkFolder } from "../discovery/helpers.js";
import { putValidData } from "../scripts/fixtures/data-dir.js";
import { newRepo } from "../scripts/fixtures/git-repo.js";
import { tempDir } from "../scripts/fixtures/temp-dir.js";
import { indexWith, PLUGIN_ID, readRepo, ROOT, textOf } from "./helpers.js";

function repoWithSite() {
  const { root, dataDir, commitAll } = newRepo();
  putValidData(dataDir);
  cpSync(join(ROOT, "site"), join(root, "site"), { recursive: true });
  cpSync(join(ROOT, "methodology.md"), join(root, "methodology.md"));
  commitAll("2030-01-01T00:00:00Z");
  return root;
}

const snapshot = (folder: string) =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((item) => item.isFile())
    .map((item) => join(item.parentPath, item.name))
    .sort()
    .map((file) => [file, readFileSync(file, "utf8")]);

describe("buildSite", () => {
  it("replaces build/site only, with the bytes that build-index writes", () => {
    const root = repoWithSite();
    const folder = join(root, "build", "site");
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, "old.html"), "");
    writeFileSync(join(root, "build", "other.js"), "");

    const count = buildSite(root);
    const first = snapshot(folder);
    expect(first).toHaveLength(count);
    expect(existsSync(join(folder, "old.html"))).toBe(false);
    expect(existsSync(join(root, "build", "other.js"))).toBe(true);
    expect(existsSync(join(folder, "plugins", `${PLUGIN_ID}.html`))).toBe(true);
    writeIndex(root);
    expect(readFileSync(join(folder, "index.json"))).toEqual(readFileSync(join(root, "index.json")));

    buildSite(root);
    expect(snapshot(folder)).toEqual(first);
  });

  it.each(["build", "build/site"])("doesn't delete through a link at %s", (link) => {
    const root = tempDir();
    const elsewhere = tempDir();
    mkdirSync(join(elsewhere, "site"));
    writeFileSync(join(elsewhere, "site", "keep.txt"), "");
    linkFolder(elsewhere, join(root, link));
    expect(() => { writeSite(root, new Map([["a.html", ""]])); }).toThrow(/symbolic link/);
    expect(existsSync(join(elsewhere, "site", "keep.txt"))).toBe(true);
  });

  it.each(["../a.html", "plugins/../../a.html", "/a.html", "a//b.html", "A.html", "a\\b.html", ".", "", "plugins/.html"])(
    "refuses the path %j before deleting anything",
    (file) => {
      const root = tempDir();
      const folder = join(root, "build", "site");
      writeSite(root, new Map([["old.html", ""]]));
      expect(() => outputPath(folder, file)).toThrow(/Unsafe path/);
      expect(() => { writeSite(root, new Map([[file, ""]])); }).toThrow(/Unsafe path/);
      expect(existsSync(join(folder, "old.html"))).toBe(true);
    },
  );

  it("accepts the longest id the data allows", () => {
    expect(outputPath(tempDir(), `plugins/${"a".repeat(200)}.html`)).toMatch(/a\.html$/);
  });
});

describe("corrections", () => {
  const parse = (value: unknown) => parseCorrections(Buffer.from(JSON.stringify(value)));
  const entry = {
    date: "2030-01-01",
    pluginIds: [PLUGIN_ID, "gone--plugin"],
    wrong: "The run count was wrong.",
    changed: "It is right now.",
    url: "https://github.com/Ri4dH/dudcheck/issues/1",
  };
  const page = (corrections: Parameters<typeof createCorrectionsPage>[0]) =>
    textOf(html`${createCorrectionsPage(corrections, collectFacts(indexWith({}, []))).content}`.text);

  it("says so when there are none", () => {
    expect(page(parseCorrections(Buffer.from(readRepo("site/corrections.json"))))).toMatch(
      /No corrections yet|What was wrong/,
    );
    expect(page([])).toContain("No corrections yet");
  });

  it("lists the newest first, with plugins that are no longer listed", () => {
    const corrections = parse({
      schemaVersion: 1,
      corrections: [entry, { ...entry, date: "2031-01-01", pluginIds: [] }],
    });
    const text = page(corrections);
    expect(text.indexOf("2031-01-01")).toBeLessThan(text.indexOf("2030-01-01"));
    for (const part of ["ponytail", "gone--plugin", entry.wrong, entry.changed, entry.url]) {
      expect(text).toContain(part);
    }
  });

  it.each([
    { ...entry, url: "http://example.com" },
    { ...entry, pluginIds: ["../x"] },
    { ...entry, date: "yesterday" },
    { ...entry, extra: 1 },
  ])("refuses a bad entry", (bad) => {
    expect(() => parse({ schemaVersion: 1, corrections: [bad] })).toThrow(/corrections\.json/);
  });
});
