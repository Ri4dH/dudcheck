import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { roundComparison } from "../../scripts/lib/round.js";
import { writeImport } from "../../scripts/lib/write-import.js";
import { evidenceFileSchema, pluginFileSchema } from "../../src/evidence/schemas.js";
import { evidenceExample, pluginExample } from "../fixtures/examples.js";
import { EVIDENCE_FILE, PLUGIN_FILE, put } from "./fixtures/data-dir.js";
import { tempDir } from "./fixtures/temp-dir.js";

const study = () => ({
  plugins: [pluginFileSchema.parse(pluginExample())],
  evidence: [evidenceFileSchema.parse(evidenceExample())],
});
const read = (dir: string, file: string): unknown =>
  JSON.parse(readFileSync(join(dir, file), "utf8"));

it("writes both files, and keeps the author's reply when it runs again", () => {
  const dir = tempDir();
  const authorReply = { text: "Made up.", url: "https://example.com/", date: "2027-01-01" };
  put(dir, PLUGIN_FILE, { ...pluginExample(), authorReply });
  writeImport(dir, study());
  expect(read(dir, PLUGIN_FILE)).toEqual({ ...pluginExample(), authorReply });
  expect(read(dir, EVIDENCE_FILE)).toEqual(evidenceExample());
});

it("writes nothing if another study's entry for the plugin says something else", () => {
  const dir = tempDir();
  put(dir, PLUGIN_FILE, { ...pluginExample(), pluginNames: ["other"] });
  expect(() => {
    writeImport(dir, study());
  }).toThrow("says something else");
  expect(existsSync(join(dir, EVIDENCE_FILE))).toBe(false);
});

it("rounds what was measured, and leaves out what wasn't", () => {
  const sample = { tasks: 15, runsPlugin: 30, runsComparator: 30 };
  const cost = { ratio: 1.23456, ci95: null };
  expect(roundComparison("x", { sample, cost, pass: null })).toEqual({
    sample,
    cost: { ratio: 1.235, ci95: null },
    pass: null,
  });
});
