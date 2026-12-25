import { describe, expect, it } from "vitest";
import {
  evidenceFileSchema,
  indexSchema,
  pluginFileSchema,
} from "../../src/evidence/schemas.js";
import { judgeEvidence } from "../../src/verdict/verdict.js";
import { evidenceExample, pluginExample } from "../fixtures/examples.js";

const evidenceOk = (change: object) =>
  evidenceFileSchema.safeParse({ ...evidenceExample(), ...change }).success;
const pluginOk = (change: object) =>
  pluginFileSchema.safeParse({ ...pluginExample(), ...change }).success;
const studyOk = (change: object) =>
  evidenceOk({ study: { ...evidenceExample().study, ...change } });

describe("plugin files", () => {
  it("accepts the documented example unchanged", () => {
    expect(pluginFileSchema.parse(pluginExample())).toEqual(pluginExample());
  });

  it("accepts an id with a plugin suffix", () => {
    expect(pluginOk({ id: "dietrichgebert--ponytail--extra" })).toBe(true);
  });

  it.each([
    ["an id for another repo", { id: "someone--ponytail" }],
    ["an id that only shares a prefix", { id: "dietrichgebert--ponytail2" }],
    ["an upper-case id", { id: "DietrichGebert--ponytail" }],
    ["path traversal in the id", { id: "dietrichgebert--ponytail--.." }],
    ["a slash in the id", { id: "dietrichgebert--ponytail--a/b" }],
    ["an upper-case repo", { repo: "DietrichGebert/ponytail" }],
    ["a repo without an owner", { repo: "ponytail" }],
    ["an http homepage", { homepage: "http://example.com" }],
    ["a javascript homepage", { homepage: "javascript:alert(1)" }],
    ["an escape sequence in the name", { name: "pony\u001b[31mtail" }],
    ["an empty name", { name: "" }],
    ["a malformed content hash", { contentHashes: ["abc"] }],
    ["an unknown schema version", { schemaVersion: 2 }],
    ["an unknown key", { extra: true }],
  ])("rejects %s", (_name, change) => {
    expect(pluginOk(change)).toBe(false);
  });

  describe("notTested", () => {
    const notTested = {
      pluginNames: ["ponytail-extra"],
      repos: ["dietrichgebert/ponytail", "old-owner/ponytail"],
      reason: "The study tested something else.",
    };

    it("accepts the plugins of the repo that a study didn't test", () => {
      expect(pluginOk({ notTested })).toBe(true);
    });

    it.each([
      ["no plugin names", { pluginNames: [] }],
      ["a plugin that was tested", { pluginNames: ["Ponytail"] }],
      ["repos that leave out the entry's own", { repos: ["old-owner/ponytail"] }],
      ["an upper-case repo", { repos: ["dietrichgebert/ponytail", "Old/ponytail"] }],
      ["no reason", { reason: "" }],
    ])("rejects %s", (_name, change) => {
      expect(pluginOk({ notTested: { ...notTested, ...change } })).toBe(false);
    });
  });

  it("limits an author's reply to 500 characters", () => {
    const reply = (length: number) => ({
      authorReply: { text: "a".repeat(length), url: "https://example.com/r", date: "2026-12-24" },
    });
    expect(pluginOk(reply(500))).toBe(true);
    expect(pluginOk(reply(501))).toBe(false);
  });
});

describe("evidence files", () => {
  it("accepts the documented example, which gives the documented verdict", () => {
    const evidence = evidenceFileSchema.parse(evidenceExample());
    expect(evidence).toEqual(evidenceExample());
    expect(judgeEvidence(evidence).verdict).toBe("UNCLEAR");
  });

  it.each([
    ["cost not measured", { cost: null }],
    ["pass rate not measured", { pass: null }],
    ["an unpublished cost interval", { cost: { ratio: 0.989, ci95: null } }],
    ["an unpublished pass interval", { pass: { ...evidenceExample().pass, ciPp95: null } }],
  ])("accepts %s", (_name, change) => {
    expect(evidenceOk(change)).toBe(true);
  });

  const pass = evidenceExample().pass;
  it.each([
    ["a missing cost field", { cost: undefined }],
    ["a reversed interval", { cost: { ratio: 0.989, ci95: [1.126, 0.809] } }],
    ["a cost interval without its estimate", { cost: { ratio: 0.989, ci95: [1, 1.1] } }],
    ["a pass interval without its estimate", { pass: { ...pass, ciPp95: [4, 10] } }],
    ["a cost ratio of zero", { cost: { ratio: 0, ci95: null } }],
    ["an infinite cost ratio", { cost: { ratio: Infinity, ci95: null } }],
    ["a pass rate above 1", { pass: { ...pass, plugin: 90 } }],
    ["pass rates that disagree with diffPp", { pass: { ...pass, diffPp: 3.6 } }],
    ["zero runs", { sample: { tasks: 15, runsPlugin: 0, runsComparator: 30 } }],
    ["a fractional task count", { sample: { tasks: 1.5, runsPlugin: 30, runsComparator: 30 } }],
    ["an unknown comparator", { comparator: "nothing" }],
    ["an unknown nested key", { sample: { ...evidenceExample().sample, extra: 1 } }],
  ])("rejects %s", (_name, change) => {
    expect(evidenceOk(change)).toBe(false);
  });

  it.each([
    ["an http url", { url: "http://example.com" }],
    ["an impossible date", { date: "2026-02-30" }],
    ["an unknown relationship", { relationship: "friend" }],
    ["a study id that isn't path-safe", { id: "../x" }],
    ["a short commit", { sourceCommit: "caeb74c" }],
  ])("rejects a study with %s", (_name, change) => {
    expect(studyOk(change)).toBe(false);
  });

  it("accepts a short condition, and rejects an empty, long or unsafe one", () => {
    expect(evidenceOk({ condition: "made-up mode only" })).toBe(true);
    for (const condition of ["", "a".repeat(101), "a\u001b[31m", null]) {
      expect(evidenceOk({ condition })).toBe(false);
    }
  });

  describe("sources without a commit, file or license", () => {
    const archived = {
      sourceCommit: null,
      retrievedAt: "2026-12-24",
      archiveUrl: "https://web.archive.org/web/20261224000000/https://example.com/post",
    };

    it.each([
      ["no source file", { sourceFile: null }],
      ["no license", { license: null }],
      ["no commit, but a retrieval date and archive", archived],
      ["none of the three, but a retrieval date and archive", { ...archived, sourceFile: null, license: null }],
      ["a commit as well as a retrieval date and archive", { ...archived, sourceCommit: "a".repeat(40) }],
    ])("accepts %s", (_name, change) => {
      expect(studyOk(change)).toBe(true);
    });

    it.each([
      ["no commit and nothing else", { sourceCommit: null }],
      ["no commit and no retrieval date", { ...archived, retrievedAt: undefined }],
      ["no commit and no archive", { ...archived, archiveUrl: undefined }],
      ["an http archive", { ...archived, archiveUrl: "http://example.com" }],
      ["an impossible retrieval date", { ...archived, retrievedAt: "2026-02-30" }],
      ["an http archive even with a commit", { archiveUrl: "http://example.com" }],
      ["a missing commit field", { ...archived, sourceCommit: undefined }],
      ["a missing license field", { license: undefined }],
      ["a missing source file field", { sourceFile: undefined }],
      ["an empty license", { license: "" }],
    ])("rejects %s", (_name, change) => {
      expect(studyOk(change)).toBe(false);
    });

    it("names the missing field", () => {
      const study = { ...evidenceExample().study, sourceCommit: null };
      const result = evidenceFileSchema.safeParse({ ...evidenceExample(), study });
      expect(result.error?.issues.map(({ path }) => path.join("."))).toEqual([
        "study.retrievedAt",
        "study.archiveUrl",
      ]);
    });
  });

  it("allows for published pass rates rounded to three decimals", () => {
    // 26/30 - 27/30, published as 0.867, 0.9 and -3.3.
    const rounded = { plugin: 0.867, comparator: 0.9, diffPp: -3.3, ciPp95: [-10, 0] };
    expect(evidenceOk({ pass: rounded })).toBe(true);
  });
});

describe("index", () => {
  const index = () => ({
    schemaVersion: 1,
    generatedAt: "2026-12-24T12:00:00Z",
    dataCommit: "caeb74c060f5c9523d101abc926b5a309f85d693",
    plugins: [pluginExample()],
    evidence: [evidenceExample()],
  });

  it("drops unknown keys at every level, so old versions keep working", () => {
    const newer = {
      ...index(),
      extra: 1,
      plugins: [{ ...pluginExample(), extra: 1 }],
      evidence: [
        { ...evidenceExample(), extra: 1, study: { ...evidenceExample().study, extra: 1 } },
      ],
    };
    expect(indexSchema.parse(newer)).toEqual(index());
  });

  it("still checks the values it knows", () => {
    const bad = { ...index(), plugins: [{ ...pluginExample(), homepage: "http://example.com" }] };
    expect(indexSchema.safeParse(bad).success).toBe(false);
  });
});
