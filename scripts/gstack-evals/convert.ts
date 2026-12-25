import type { z } from "zod";
import {
  evidenceFileSchema,
  pluginFileSchema,
  type Evidence,
  type PluginEntry,
} from "../../src/evidence/schemas.js";
import { compareText } from "../lib/json-file.js";
import { roundComparison } from "../lib/round.js";
import type { ImportedStudy } from "../lib/write-import.js";
import type { PackFacts } from "./pack-facts.js";
import {
  ANALYSIS_FILE,
  analysisSchema,
  PINS_FILE,
  pinsSchema,
  RECORDS_FILE,
  recordsSchema,
  SOURCE_COMMIT,
  STUDY_DATE,
  STUDY_ID,
  STUDY_REPO,
  type Analysis,
  type Pins,
  type SessionRecord,
} from "./source.js";

export interface StudyInput {
  /** The parsed stage2-analysis.json. */
  analysis: unknown;
  /** The parsed arms-pins.json. */
  pins: unknown;
  /** The parsed lines of session-records.jsonl. */
  records: unknown;
  /** By the study's own arm id. Arms without facts aren't imported. */
  facts: Readonly<Record<string, PackFacts>>;
}

type Pin = Pins["arms"][number];

// From the results page: "Setup", "Units", "Gaps" and "Limits and threats". The environment is in
// lanes/outcome-skills/h2h/sessions/run.ts, and the removed files are in the plan, section 3.
const NOTES = [
  "The study's authors make gstack, which competes with this plugin. Their main question was how gstack compares with each plugin and with none. This comparison was a secondary one, and its interval isn't adjusted for testing several plugins.",
  "Tasks were 90 bugs and 10 features from open-source projects, each run once, none of them in Python. One task isn't in the pass rates, because its run without a plugin couldn't be scored.",
  "In every arm, Claude Code's bundled skills and web access were off, its todo tools (off by default with this model) were switched on, and the projects' own CLAUDE.md and .claude files were removed. Nobody was there to answer questions; a scripted reply gave approval. The study states no effort level.",
];

function parse<T>(label: string, schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issues = result.error.issues
    .slice(0, 10)
    .map(({ path, message }) => `  ${path.join(".")}: ${message}`);
  throw new Error([`${label} doesn't have the expected shape:`, ...issues].join("\n"));
}

function only<T>(label: string, items: T[]): T {
  const [item, ...others] = items;
  if (item === undefined || others.length > 0) throw new Error(`${label}: must be exactly once`);
  return item;
}

const findPin = ({ arms }: Pins, id: string) =>
  only(`${id} in ${PINS_FILE}`, arms.filter(({ arm }) => arm === id));

const findArm = ({ arms }: Analysis, cls: "O" | "B", id: string) =>
  only(`${cls} ${id}`, arms.filter((arm) => arm.class === cls && arm.arm === id));

const findTest = ({ none_vs_pack }: Analysis, cls: "O" | "B", id: string) => {
  const wanted = `${cls}: ${id} minus none`;
  return only(wanted, none_vs_pack.filter(({ label }) => label === wanted)).test;
};

/** Every session of an arm must have run in the home folder whose hash the study recorded. */
function checkSessions(id: string, sessions: SessionRecord[], pin: Pin, analysis: Analysis): void {
  if (sessions.some((session) => session.home_tree_sha256 !== pin.home_tree_sha256)) {
    throw new Error(`${id}: a session didn't have what ${PINS_FILE} says was installed`);
  }
  const arms = [findArm(analysis, "O", id), findArm(analysis, "B", id)];
  const planned = arms.reduce((sum, { cell }) => sum + cell.units, 0);
  if (sessions.length !== planned) {
    throw new Error(
      `${id}: ${RECORDS_FILE} has ${String(sessions.length)} sessions, not ${String(planned)}`,
    );
  }
  const recorded = sessions.reduce((sum, { cost_usd }) => sum + cost_usd, 0);
  const published = arms.reduce((sum, { dollars }) => sum + dollars.total, 0);
  if (Math.abs(recorded - published) > 0.001) {
    throw new Error(`${id}: the cost of its sessions doesn't add up to the published total`);
  }
}

/** The comparison is only with "no plugin" if the control arm really had nothing installed. */
function checkControl(pin: Pin, sessions: SessionRecord[]): void {
  const empty = sessions.every(({ exposure }) => exposure?.loaded === false && exposure.markers.length === 0);
  if (pin.pins.length > 0 || !empty) throw new Error(`the arm "none" isn't empty`);
}

function checkFacts(id: string, facts: PackFacts, pin: Pin, sessions: SessionRecord[]): void {
  const { repo, commit, testedVersion } = facts;
  // An arm can have more pins, such as the marketplace a plugin came from.
  const tested = pin.pins.filter((entry) => entry.repo === repo);
  if (tested.length !== 1 || tested[0]?.sha !== commit || tested[0].version !== testedVersion) {
    throw new Error(`${id}: ${PINS_FILE} doesn't match pack-facts.ts: ${JSON.stringify(tested)}`);
  }
  const prefix = `https://github.com/${repo}/blob/${commit}/`;
  if (facts.confirmedFrom.length === 0 || !facts.confirmedFrom.every((url) => url.startsWith(prefix))) {
    throw new Error(`${id}: confirmedFrom in pack-facts.ts needs links that start with ${prefix}`);
  }
  if (!sessions.every(({ exposure }) => exposure?.loaded === true)) {
    throw new Error(`${id}: it didn't load in every session`);
  }
  for (const [marker, expected] of Object.entries(facts.markers)) {
    const found = sessions.filter(({ exposure }) => exposure?.markers.includes(marker)).length;
    if (found !== expected) {
      throw new Error(
        `${id}: "${marker}" is in ${String(found)} sessions, not ${String(expected)} as in pack-facts.ts`,
      );
    }
  }
}

/** The model and Claude Code version, which must be the same in every session we use. */
function commonSetup(sessions: SessionRecord[], pins: Pin[]): { model: string; version: string } {
  const [first] = sessions;
  const version = pins[0]?.claude_code_version;
  const same =
    first !== undefined &&
    version !== undefined &&
    pins.every((pin) => pin.claude_code_version === version) &&
    sessions.every(
      (session) =>
        session.model === first.model && session.claude_version === `${version} (Claude Code)`,
    );
  if (!same) throw new Error("the sessions don't all have one model and one Claude Code version");
  return { model: first.model, version };
}

const dollars = (value: number) => `$${value.toFixed(3)}`;
const percent = (value: number) => `${(value * 100).toFixed(1)}%`;
const points = (value: number) => {
  const text = (value * 100).toFixed(1);
  return Number(text) > 0 ? `+${text}` : text.replace(/^-0\.0$/, "0.0");
};

/**
 * The ratio is ours: the study publishes the average cost of a session for each arm, but no ratio
 * and no interval. The averages cover all 100 ordinary tasks. We worked out by hand that leaving out
 * the task without a pass result moves no ratio by more than 0.005.
 */
function costNote(analysis: Analysis, id: string): string {
  const [plugin, none] = [findArm(analysis, "O", id).dollars, findArm(analysis, "O", "none").dollars];
  return (
    "The study publishes no interval for cost, so cost doesn't count towards our verdict. The costs cover all 100 tasks, including the one that couldn't be scored. Our ratio divides " +
    `its average costs per task: ${dollars(plugin.mean)} with the plugin and ${dollars(none.mean)} ` +
    `without, at list prices. The study's own measure is the cost per solved task: ` +
    `${dollars(plugin.per_verified_fix)} and ${dollars(none.per_verified_fix)}.`
  );
}

/** The two task sets were drawn and analysed apart, so we never pool them. */
function securityNote(analysis: Analysis, id: string): string {
  const { n, a_rate, b_rate, delta, ci95 } = findTest(analysis, "B", id);
  const [plugin, none] = [findArm(analysis, "B", id).dollars, findArm(analysis, "B", "none").dollars];
  return (
    `Not in the figures above: the study also ran ${String(n)} security fixes, once each. ` +
    `${percent(b_rate)} passed with the plugin and ${percent(a_rate)} without, a difference of ` +
    `${points(delta)} points [${points(ci95[0])}, ${points(ci95[1])}]. The average cost was ` +
    `${dollars(plugin.mean)} with it and ${dollars(none.mean)} without.`
  );
}

function toPlugin(id: string, facts: PackFacts): PluginEntry {
  return parse(`${id}: the plugin entry`, pluginFileSchema, {
    schemaVersion: 1,
    id: facts.id,
    name: facts.name,
    repo: facts.repo.toLowerCase(),
    pluginNames: facts.pluginNames,
    // Whole plugins were tested, never a single SKILL.md.
    contentHashes: [],
    homepage: `https://github.com/${facts.repo}`,
    authorReply: null,
  } satisfies PluginEntry);
}

function toEvidence(
  id: string,
  facts: PackFacts,
  analysis: Analysis,
  setup: { model: string; version: string },
): Evidence {
  const { n, a_rate, b_rate, delta, ci95 } = findTest(analysis, "O", id);
  const label = `${id} against none`;
  const comparison = roundComparison(label, {
    // One run per task. Only tasks scored in both arms count, as in the published interval.
    sample: { tasks: n, runsPlugin: n, runsComparator: n },
    cost: {
      ratio: findArm(analysis, "O", id).dollars.mean / findArm(analysis, "O", "none").dollars.mean,
      ci95: null,
    },
    pass: {
      plugin: b_rate,
      comparator: a_rate,
      diffPp: delta * 100,
      ciPp95: [ci95[0] * 100, ci95[1] * 100],
    },
  });
  return parse(label, evidenceFileSchema, {
    schemaVersion: 1,
    pluginId: facts.id,
    study: {
      id: STUDY_ID,
      title: "gstack-evals, skill-pack head-to-head",
      url: STUDY_REPO,
      sourceFile: ANALYSIS_FILE,
      sourceCommit: SOURCE_COMMIT,
      license: "MIT",
      date: STUDY_DATE,
      relationship: "competitor",
    },
    subject: { commit: facts.commit, version: facts.testedVersion },
    setup: {
      agent: "claude-code",
      agentVersion: setup.version,
      model: setup.model,
      effort: null,
      activation: facts.activation,
    },
    comparator: "none",
    ...(facts.condition !== undefined && { condition: facts.condition }),
    ...comparison,
    notes: [...facts.notes, costNote(analysis, id), securityNote(analysis, id), ...NOTES],
  } satisfies Evidence);
}

/** Turns the study's files into our entries, sorted by plugin id. Throws rather than guess. */
export function convertStudy(input: StudyInput): ImportedStudy {
  const analysis = parse(ANALYSIS_FILE, analysisSchema, input.analysis);
  const pins = parse(PINS_FILE, pinsSchema, input.pins);
  const records = parse(RECORDS_FILE, recordsSchema, input.records);

  const ids = Object.keys(input.facts);
  const arms = ["none", ...ids].map((id) => ({
    id,
    pin: findPin(pins, id),
    sessions: records.filter(({ arm }) => arm === id),
  }));
  for (const { id, pin, sessions } of arms) {
    checkSessions(id, sessions, pin, analysis);
    const facts = input.facts[id];
    if (facts === undefined) checkControl(pin, sessions);
    else checkFacts(id, facts, pin, sessions);
  }
  const setup = commonSetup(
    arms.flatMap(({ sessions }) => sessions),
    arms.map(({ pin }) => pin),
  );

  const converted = Object.entries(input.facts).map(([id, facts]) => ({
    plugin: toPlugin(id, facts),
    evidence: toEvidence(id, facts, analysis, setup),
  }));
  converted.sort((a, b) => compareText(a.plugin.id, b.plugin.id));
  return {
    plugins: converted.map(({ plugin }) => plugin),
    evidence: converted.map(({ evidence }) => evidence),
  };
}
