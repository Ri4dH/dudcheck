import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tempDir } from "./temp-dir.js";

export interface GitRepo {
  root: string;
  dataDir: string;
  /** Runs git in the repo, unaffected by the settings of whoever runs the tests. */
  git: (...args: string[]) => string;
  /** Commits everything, at a fixed time, and returns the commit. */
  commitAll: (date: string) => string;
}

function runGit(cwd: string, home: string, args: string[], date?: string): string {
  // Drop GIT_DIR and the like, which are set when the tests run from a git hook.
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([key]) => !key.toUpperCase().startsWith("GIT_")),
  );
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...env,
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_GLOBAL: join(home, "gitconfig"),
      ...(date === undefined ? {} : { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date }),
    },
  }).trim();
}

/** Wraps a folder that is, or will become, a git repo. */
export function openRepo(root: string): GitRepo {
  const home = tempDir();
  writeFileSync(join(home, "gitconfig"), "");
  const git = (...args: string[]) => runGit(root, home, args);
  return {
    root,
    dataDir: join(root, "data"),
    git,
    commitAll: (date) => {
      git("add", "--all");
      runGit(root, home, ["commit", "--quiet", "--no-verify", "--message", "test"], date);
      return git("rev-parse", "HEAD");
    },
  };
}

/** A new, empty repo in a temporary folder, with a `data/` folder. */
export function newRepo(): GitRepo {
  const root = tempDir();
  const repo = openRepo(root);
  repo.git("init", "--quiet", "--initial-branch=main");
  for (const [key, value] of [
    ["user.name", "Test"],
    ["user.email", "test@example.com"],
    ["commit.gpgsign", "false"],
    ["core.autocrlf", "false"],
    ["core.hooksPath", join(root, ".git", "no-hooks")],
  ] as const) {
    repo.git("config", key, value);
  }
  mkdirSync(repo.dataDir);
  return repo;
}
