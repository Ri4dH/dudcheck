import { execFileSync } from "node:child_process";
import { compareText } from "./json-file.js";

export interface DataCommit {
  commit: string;
  /** The commit's date in UTC, such as `2026-12-24T10:00:00Z`. */
  date: string;
}

/** Runs git with an argument list, never through a shell. */
function git(root: string, args: readonly string[]): string {
  // Git sets variables such as GIT_DIR when it runs a hook. They would point at another repo.
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      ([key]) => !/^GIT_(DIR|WORK_TREE|INDEX_FILE|COMMON_DIR|PREFIX|NAMESPACE)$/i.test(key),
    ),
  );
  try {
    return execFileSync("git", args, {
      cwd: root,
      encoding: "utf8",
      env: { ...env, GIT_OPTIONAL_LOCKS: "0" },
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 10_000_000,
    });
  } catch (error) {
    const stderr = (error as { stderr?: unknown }).stderr;
    const reason = typeof stderr === "string" && stderr !== "" ? stderr : String(error);
    throw new Error(`git ${args[0] ?? ""} failed in ${root}: ${reason.trim()}`, { cause: error });
  }
}

/** False in a new repo without commits. */
function hasHead(root: string): boolean {
  try {
    git(root, ["rev-parse", "--verify", "--quiet", "HEAD"]);
    return true;
  } catch {
    return false;
  }
}

/**
 * The last commit that changed `data/`. Throws if the files on disk aren't exactly that commit's,
 * or if the clone is too shallow to know.
 */
export function lastDataCommit(root: string): DataCommit {
  if (git(root, ["rev-parse", "--show-prefix"]).trim() !== "") {
    throw new Error(`${root} isn't the top folder of its git repository.`);
  }
  const found = hasHead(root)
    ? git(root, ["rev-list", "--max-count=1", "--timestamp", "HEAD", "--", "data"]).trim()
    : "";
  const [timestamp, commit] = found.split(" ");
  if (timestamp === undefined || commit === undefined) {
    throw new Error("There is no commit with data/ in it yet. Commit data/ first.");
  }

  refuseUncommitted(root);
  refuseCutOff(root, commit);
  const date = new Date(Number(timestamp) * 1000).toISOString().replace(".000Z", "Z");
  return { commit, date };
}

function refuseUncommitted(root: string): void {
  // Ignored files count too: the data checks would read them, but no commit has them.
  const output = git(root, [
    "status",
    "--porcelain=v1",
    "-z",
    "--no-renames",
    "--untracked-files=all",
    "--ignored=matching",
    "--",
    "data",
  ]);
  const files = output
    .split("\0")
    .filter((line) => line !== "")
    .map((line) => line.slice(3))
    .filter((file) => file !== ".DS_Store" && !file.endsWith("/.DS_Store"))
    .sort(compareText);
  if (files.length === 0) return;
  throw new Error(
    [
      "data/ has changes that aren't committed, so no commit describes it. Commit them first:",
      ...files.map((file) => `  ${file.replace(/\p{Cc}/gu, "?")}`),
    ].join("\n"),
  );
}

/**
 * In a shallow clone, git treats the oldest commits it has as if they had no parents and added
 * every file. If the answer is one of those, the real last change may be older. Any other answer is
 * right: its parents are there and differ from it in `data/`.
 */
function refuseCutOff(root: string, commit: string): void {
  // The first command gives the parents this clone has, the second those the commit names.
  const known = git(root, ["rev-list", "--max-count=1", "--parents", commit]).trim().split(" ");
  const [headers = ""] = git(root, ["cat-file", "commit", commit]).split("\n\n");
  const named = headers.split("\n").filter((line) => line.startsWith("parent "));
  if (known.length - 1 === named.length) return;
  throw new Error(
    "This shallow clone doesn't reach the last change to data/, so the commit can't be known. " +
      "Run `git fetch --unshallow`, or set `fetch-depth: 0` for actions/checkout in CI.",
  );
}
