import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { collectFacts, type PluginFacts } from "../../scripts/site/facts.js";
import { renderSite, type SiteInput } from "../../scripts/site/site.js";
import {
  evidenceFileSchema,
  pluginFileSchema,
  type Evidence,
  type EvidenceIndex,
  type PluginEntry,
} from "../../src/evidence/schemas.js";
import { realIndex } from "../cli/helpers.js";
import { evidenceExample, pluginExample } from "../fixtures/examples.js";

export const ROOT = fileURLToPath(new URL("../..", import.meta.url));
export const readRepo = (file: string) => readFileSync(`${ROOT}/${file}`, "utf8");

/** The site as `build-site` makes it, but from the data on disk instead of the last commit. */
export const render = (index: EvidenceIndex = realIndex(), more: Partial<SiteInput> = {}) =>
  renderSite({
    index,
    corrections: [],
    methodology: readRepo("methodology.md"),
    notice: readRepo("data/evidence/NOTICE.md"),
    assets: { "style.css": readRepo("site/style.css"), "favicon.svg": readRepo("site/favicon.svg") },
    ...more,
  });

export function fileOf(files: ReadonlyMap<string, string>, name: string): string {
  const content = files.get(name);
  if (content === undefined) throw new Error(`the site has no ${name}`);
  return content;
}

const ENTITIES: Readonly<Record<string, string>> = { lt: "<", gt: ">", quot: '"', "#39": "'", amp: "&" };

export const unescape = (text: string) =>
  text.replace(/&(lt|gt|quot|#39|amp);/g, (_, name: string) => ENTITIES[name] ?? "");

/** What a reader sees: no tags, single spaces. */
export const textOf = (markup: string) =>
  unescape(
    markup
      .replace(/<(?:style|head)>[^]*?<\/(?:style|head)>/g, "")
      .replace(/<\/?(?:code|a|time|strong|em|span)\b[^>]*>/g, "")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/\s+/g, " ")
    .trim();

/** All text without any spaces, for text that may be broken over lines anywhere. */
export const packed = (text: string) => text.replace(/\s+/g, "");

export type EvidenceChange = Omit<Partial<Evidence>, "study" | "setup" | "subject"> & {
  study?: Partial<Evidence["study"]>;
  setup?: Partial<Evidence["setup"]>;
  subject?: Partial<Evidence["subject"]>;
};

/** A made-up index with one plugin. Everything is checked against the real schemas. */
export function indexWith(plugin: Partial<PluginEntry>, changes: EvidenceChange[]): EvidenceIndex {
  const example = evidenceExample();
  return {
    schemaVersion: 1,
    generatedAt: "2030-01-01T00:00:00Z",
    dataCommit: "b".repeat(40),
    plugins: [pluginFileSchema.parse({ ...pluginExample(), ...plugin })],
    evidence: changes.map((change) =>
      evidenceFileSchema.parse({
        ...example,
        ...change,
        study: { ...example.study, ...change.study },
        setup: { ...example.setup, ...change.setup },
        subject: { ...example.subject, ...change.subject },
      }),
    ),
  };
}

export const PLUGIN_ID = pluginExample().id;

export function factsOf(index: EvidenceIndex): PluginFacts {
  const [facts] = collectFacts(index);
  if (facts === undefined) throw new Error("the index has no plugins");
  return facts;
}

const cost = (ratio: number, low: number, high: number): Evidence["cost"] => ({
  ratio,
  ci95: [low, high],
});
const pass = (diffPp: number, low: number, high: number): Evidence["pass"] => ({
  plugin: (50 + diffPp) / 100,
  comparator: 0.5,
  diffPp,
  ciPp95: [low, high],
});

const FLAT_COST = cost(1, 0.95, 1.05);
const FLAT_PASS = pass(0, -2, 2);
const DEARER: EvidenceChange = { cost: cost(1.2, 1.1, 1.3), pass: FLAT_PASS };
const HELPFUL: EvidenceChange = { cost: FLAT_COST, pass: pass(10, 5, 15) };

/** Made-up evidence for every verdict, and for everything that can be missing. */
export const SCENARIOS: Readonly<Record<string, { verdict: string; changes: EvidenceChange[] }>> = {
  hurts: { verdict: "HURTS", changes: [{ cost: FLAT_COST, pass: pass(-10, -15, -5) }] },
  "costs more": { verdict: "COSTS MORE", changes: [DEARER] },
  helps: { verdict: "HELPS", changes: [HELPFUL] },
  dud: { verdict: "DUD", changes: [{ cost: FLAT_COST, pass: FLAT_PASS }] },
  unclear: { verdict: "UNCLEAR", changes: [{}] },
  mixed: {
    verdict: "MIXED",
    changes: [{ cost: cost(1.2, 1.1, 1.3), pass: pass(10, 5, 15) }],
  },
  conflicting: {
    verdict: "CONFLICTING",
    changes: [
      { ...DEARER, study: { id: "one", title: "Study one" }, condition: "only on Mondays" },
      {
        ...HELPFUL,
        study: { id: "two", title: "Study two", relationship: "competitor" },
        setup: { activation: "forced" },
      },
    ],
  },
  "no evidence": { verdict: "UNTESTED", changes: [] },
  "placebo only": { verdict: "UNTESTED", changes: [{ comparator: "placebo" }] },
  "nothing measured": { verdict: "UNCLEAR", changes: [{ cost: null, pass: null }] },
  "pass rate not measured": { verdict: "COSTS MORE", changes: [{ ...DEARER, pass: null }] },
  "no intervals": {
    verdict: "UNCLEAR",
    changes: [
      {
        cost: { ratio: 1.1, ci95: null },
        pass: { plugin: 0.5, comparator: 0.5, diffPp: 0, ciPp95: null },
        subject: { version: null },
        setup: { effort: null, model: "some-other-model" },
      },
    ],
  },
  "no source commit": {
    verdict: "COSTS MORE",
    changes: [
      {
        ...DEARER,
        study: {
          url: "https://example.com/post",
          sourceFile: null,
          sourceCommit: null,
          license: null,
          retrievedAt: "2030-01-01",
          archiveUrl: "https://archive.example/post",
          relationship: "plugin-author",
        },
      },
    ],
  },
  "two models": {
    verdict: "HELPS",
    changes: [
      { ...HELPFUL, setup: { model: "claude-haiku-5-5" }, condition: "in English only" },
      { ...DEARER, condition: "x".repeat(100) },
    ],
  },
};
