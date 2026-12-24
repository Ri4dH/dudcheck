import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { validateData } from "../../scripts/lib/validate-data.js";
import { PLUGIN_FACTS } from "../../scripts/skill-placebo/plugin-facts.js";
import { STUDY_ID } from "../../scripts/skill-placebo/source.js";
import { judgeEvidence } from "../../src/verdict/verdict.js";
import { seedRows } from "../fixtures/seed-rows.js";

/** The table's short names, and the repo each stands for. */
const PLUGIN_IDS: Record<string, string> = {
  "agent-skills": "addyosmani--agent-skills",
  caveman: "juliusbrussee--caveman",
  "compound-engineering": "everyinc--compound-engineering-plugin",
  "planning-with-files": "othmanadi--planning-with-files",
  "i-have-adhd": "ayghri--i-have-adhd",
  karpathy: "multica-ai--andrej-karpathy-skills",
  mattpocock: "mattpocock--skills",
  ponytail: "dietrichgebert--ponytail",
  superpowers: "obra--superpowers",
};

// The real files. Nothing here may depend on this repo's git state.
const dataDir = fileURLToPath(new URL("../../data/", import.meta.url));
const { problems, plugins, evidence } = validateData(dataDir);
const seed = evidence.filter(({ study }) => study.id === STUDY_ID);

describe("the data in data/", () => {
  it("passes every check", () => {
    expect(problems).toEqual([]);
  });

  it("has the nine seed plugins, each compared with nothing and with a placebo", () => {
    const ids = Object.values(PLUGIN_IDS).sort();
    expect(plugins.map(({ id }) => id)).toEqual(expect.arrayContaining(ids));
    expect(seed).toHaveLength(18);
    for (const comparator of ["none", "placebo"]) {
      const files = seed.filter((item) => item.comparator === comparator);
      expect(files.map(({ pluginId }) => pluginId).sort()).toEqual(ids);
    }
  });

  it.each(seedRows)("gives $expected for $skill, as in seed-data.md", ({ skill, expected, input }) => {
    const item = seed.find(
      ({ pluginId, comparator }) => pluginId === PLUGIN_IDS[skill] && comparator === "none",
    );
    if (item === undefined) throw new Error(`no evidence for ${skill}`);
    expect(judgeEvidence(item).verdict).toBe(expected);
    expect(item.sample).toEqual(input.sample);
    expect(item.cost).toEqual(input.cost);
    expect(item.pass).toMatchObject(input.pass ?? {});
  });

  it("names a source at the tested commit for every confirmed fact", () => {
    expect(Object.keys(PLUGIN_FACTS).sort()).toEqual(Object.keys(PLUGIN_IDS).sort());
    for (const { commit, confirmedFrom } of Object.values(PLUGIN_FACTS)) {
      expect(confirmedFrom.length).toBeGreaterThan(0);
      for (const url of confirmedFrom) expect(url).toContain(commit);
    }
  });

  it("carries the license notice of every source it copies from", () => {
    const notice = readFileSync(new URL("../../data/evidence/NOTICE.md", import.meta.url), "utf8");
    expect(notice).toContain("Copyright (c) 2026 Simon Sudarushkin");
    expect(notice).toContain("Permission is hereby granted, free of charge");
  });

  it("says which of the study's own verdicts depend on that price", () => {
    const flagged = seed.filter(({ notes }) => notes.join(" ").includes("the study's own verdict would"));
    expect(flagged.map(({ pluginId, comparator }) => [pluginId, comparator])).toEqual([
      ["addyosmani--agent-skills", "placebo"],
      ["ayghri--i-have-adhd", "placebo"],
      ["dietrichgebert--ponytail", "placebo"],
    ]);
  });

  it("says in every file of the study how it priced cache writes", () => {
    for (const { notes } of seed) expect(notes.join(" ")).toContain("priced cache writes at $5");
  });
});
