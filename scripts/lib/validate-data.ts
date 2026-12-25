import { lstatSync, readdirSync, readFileSync, statSync, type Dirent } from "node:fs";
import { join } from "node:path";
import type { z } from "zod";
import {
  evidenceFileSchema,
  pluginFileSchema,
  type Evidence,
  type PluginEntry,
} from "../../src/evidence/schemas.js";
import { compareText, MAX_FILE_BYTES, parseJson } from "./json-file.js";

export interface Problem {
  /** Path inside `data/`, always with forward slashes. Empty for the folder itself. */
  file: string;
  message: string;
}

export interface DataReport {
  problems: Problem[];
  /** The entries that match their schema. Only complete when there are no problems. */
  plugins: PluginEntry[];
  evidence: Evidence[];
}

interface Loaded<T> {
  file: string;
  value: T;
}

/** One line for the terminal. File names come from pull requests, so control characters go. */
export function formatProblem({ file, message }: Problem): string {
  const path = file === "" ? "data" : `data/${file}`;
  return `${path}: ${message}`.replace(/\p{Cc}/gu, "?");
}

export const evidenceFileName = ({ study, setup, comparator }: Evidence): string =>
  `${study.id}--${setup.model}--${comparator}.json`;

type Kind = "file" | "folder" | "symbolic link" | "special file";

function kindOf(entry: Pick<Dirent, "isFile" | "isDirectory" | "isSymbolicLink">): Kind {
  if (entry.isSymbolicLink()) return "symbolic link";
  if (entry.isDirectory()) return "folder";
  return entry.isFile() ? "file" : "special file";
}

/** Checks a data folder. Collects every problem instead of stopping at the first. */
export function validateData(dataDir: string): DataReport {
  const problems: Problem[] = [];
  const report = (file: string, message: string) => {
    problems.push({ file, message });
  };

  /** The entries of a folder that `expected` allows, by name. Reports the others. */
  function list(folder: string, expected: (name: string, kind: Kind) => boolean) {
    const path = join(dataDir, folder);
    if (lstatSync(path, { throwIfNoEntry: false })?.isDirectory() !== true) {
      report(folder, "is missing or isn't a folder");
      return [];
    }
    return readdirSync(path, { withFileTypes: true })
      .filter(({ name }) => name !== ".DS_Store")
      .map((entry) => ({
        name: entry.name,
        file: folder === "" ? entry.name : `${folder}/${entry.name}`,
        kind: kindOf(entry),
      }))
      .sort((a, b) => compareText(a.name, b.name))
      .filter(({ name, file, kind }) => {
        if (kind === "symbolic link") report(file, "is a symbolic link, which isn't allowed");
        else if (!expected(name, kind)) report(file, `unexpected ${kind}`);
        else return true;
        return false;
      });
  }

  /** Reports a file over the limit without reading it. */
  function withinLimit(file: string): boolean {
    if (statSync(join(dataDir, file)).size <= MAX_FILE_BYTES) return true;
    report(file, `is too large: the limit is ${String(MAX_FILE_BYTES)} bytes`);
    return false;
  }

  function load<T>(file: string, schema: z.ZodType<T>): Loaded<T>[] {
    if (!withinLimit(file)) return [];
    let json: unknown;
    try {
      json = parseJson(readFileSync(join(dataDir, file)));
    } catch (error) {
      report(file, error instanceof Error ? error.message : String(error));
      return [];
    }
    const result = schema.safeParse(json);
    if (result.success) return [{ file, value: result.data }];
    for (const { path, message } of result.error.issues) {
      report(file, path.length === 0 ? message : `${path.join(".")}: ${message}`);
    }
    return [];
  }

  const isJsonFile = (name: string, kind: Kind) => kind === "file" && name.endsWith(".json");
  const TEXT_FILES = ["LICENSE", "evidence/NOTICE.md"];

  if (lstatSync(dataDir, { throwIfNoEntry: false })?.isDirectory() !== true) {
    report("", "is missing or isn't a folder");
    return { problems, plugins: [], evidence: [] };
  }
  const top = list("", (name, kind) =>
    kind === "folder" ? name === "plugins" || name === "evidence" : name === "LICENSE",
  );
  const pluginFiles = list("plugins", isJsonFile);
  const evidenceEntries = list(
    "evidence",
    (name, kind) => kind === "folder" || (kind === "file" && name === "NOTICE.md"),
  );
  for (const { file } of [...top, ...evidenceEntries]) {
    if (TEXT_FILES.includes(file)) withinLimit(file);
  }

  const plugins = pluginFiles.flatMap(({ file }) => load(file, pluginFileSchema));
  checkPlugins(plugins, report);

  const evidence = evidenceEntries
    .filter(({ kind }) => kind === "folder")
    .flatMap(({ file }) => list(file, isJsonFile))
    .flatMap(({ file }) => load(file, evidenceFileSchema));
  checkEvidence(evidence, new Set(pluginFiles.map(({ file }) => file)), report);

  return {
    problems: problems.sort(
      (a, b) => compareText(a.file, b.file) || compareText(a.message, b.message),
    ),
    plugins: plugins.map(({ value }) => value),
    evidence: evidence.map(({ value }) => value),
  };
}

type Report = (file: string, message: string) => void;

function checkPlugins(plugins: Loaded<PluginEntry>[], report: Report): void {
  // Two entries with the same claim would make it unclear which one an installed plugin matches.
  const claims = new Map<string, string>();
  const claim = (file: string, key: string, label: string) => {
    const owner = claims.get(key);
    if (owner === undefined) claims.set(key, file);
    else if (owner === file) report(file, `${label} is listed twice`);
    else report(file, `${label} is also claimed by data/${owner}`);
  };

  for (const { file, value } of plugins) {
    if (file !== `plugins/${value.id}.json`) {
      report(file, `must be named "${value.id}.json", to match its id`);
    }
    for (const name of value.pluginNames) {
      const key = `name ${value.repo} ${name.toLowerCase()}`;
      claim(file, key, `plugin name "${name}" of ${value.repo}`);
    }
    for (const name of value.notTested?.pluginNames ?? []) {
      for (const repo of value.notTested?.repos ?? []) {
        claim(file, `name ${repo} ${name.toLowerCase()}`, `plugin name "${name}" of ${repo}`);
      }
    }
    for (const hash of value.contentHashes) claim(file, `hash ${hash}`, `content hash "${hash}"`);
  }
}

function checkEvidence(
  evidence: Loaded<Evidence>[],
  pluginFiles: ReadonlySet<string>,
  report: Report,
): void {
  const seen = new Map<string, string>();
  for (const { file, value } of evidence) {
    const { pluginId, study, setup, comparator, cost, pass } = value;
    const [, folder = "", name = ""] = file.split("/");

    if (name !== evidenceFileName(value)) {
      const expected = evidenceFileName(value);
      report(file, `must be named "${expected}", to match its study, model and comparator`);
    }
    if (folder !== pluginId) {
      report(file, `is in the folder "${folder}", but its pluginId is "${pluginId}"`);
    }
    const pluginFile = `plugins/${pluginId}.json`;
    if (!pluginFiles.has(pluginFile)) {
      report(file, `its plugin has no file: data/${pluginFile} doesn't exist`);
    }

    // Not in the schema, so that an old version can still read an index that covers more agents.
    if (setup.agent !== "claude-code") {
      report(file, 'setup.agent: must be "claude-code"; other agents are out of scope');
    }

    const key = JSON.stringify([pluginId, study.id, setup.model, comparator]);
    const first = seen.get(key);
    if (first === undefined) seen.set(key, file);
    else report(file, `has the same study, model and comparator as data/${first}`);

    checkDecimals(file, "cost", { ratio: cost?.ratio, ci95: cost?.ci95 }, 3, report);
    checkDecimals(file, "pass", { plugin: pass?.plugin, comparator: pass?.comparator }, 3, report);
    checkDecimals(file, "pass", { diffPp: pass?.diffPp, ciPp95: pass?.ciPp95 }, 1, report);
  }
}

function checkDecimals(
  file: string,
  group: string,
  fields: Record<string, number | readonly number[] | null | undefined>,
  places: number,
  report: Report,
): void {
  for (const [field, value] of Object.entries(fields)) {
    const numbers =
      typeof value === "number"
        ? [[`${group}.${field}`, value] as const]
        : (value ?? []).map((item, i) => [`${group}.${field}.${String(i)}`, item] as const);
    for (const [path, number] of numbers) {
      if (Number(number.toFixed(places)) !== number) {
        report(file, `${path}: has more than ${String(places)} decimal${places === 1 ? "" : "s"}`);
      }
    }
  }
}
