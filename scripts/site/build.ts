import { lstatSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { isInside } from "../../src/discovery/text.js";
import { pluginFileSchema } from "../../src/evidence/schemas.js";
import { buildIndex } from "../lib/build-index.js";
import { parseCorrections } from "./corrections.js";
import { renderSite } from "./site.js";

const ASSETS = ["style.css", "favicon.svg"];

/** Builds the site from the repo at `root` into `build/site`. Returns the number of files. */
export function buildSite(root: string): number {
  const read = (...file: string[]) => readFileSync(join(root, ...file), "utf8");
  const files = renderSite({
    index: buildIndex(root),
    corrections: parseCorrections(readFileSync(join(root, "site", "corrections.json"))),
    methodology: read("methodology.md"),
    notice: read("data", "evidence", "NOTICE.md"),
    assets: Object.fromEntries(ASSETS.map((name) => [name, read("site", name)])),
  });
  writeSite(root, files);
  return files.size;
}

/** Replaces `build/site`, and touches nothing else. */
export function writeSite(root: string, files: ReadonlyMap<string, string>): void {
  const folder = join(root, "build", "site");
  // Check every path before deleting anything.
  const targets = [...files].map(([file, content]) => [outputPath(folder, file), content] as const);
  for (const path of [dirname(folder), folder]) refuseLink(path);
  rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  for (const [target, content] of targets) {
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content, { flag: "wx" });
  }
}

/** Ids become file names, so each part must follow the id rule and stay inside the folder. */
export function outputPath(folder: string, file: string): string {
  const target = resolve(folder, file);
  const parts = file.replace(/\.(?:html|svg)$/, "").split("/");
  const isSafe = parts.every((part) => pluginFileSchema.shape.id.safeParse(part).success);
  if (!isSafe || target === resolve(folder) || !isInside(resolve(folder), target)) {
    throw new Error(`Unsafe path for a page: ${JSON.stringify(file)}`);
  }
  return target;
}

/** Deleting through a symbolic link would delete files somewhere else. */
function refuseLink(path: string): void {
  if (lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink() === true) {
    throw new Error(`${path} is a symbolic link. Remove it first.`);
  }
}
