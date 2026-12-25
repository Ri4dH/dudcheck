import { z } from "zod";

// Same rule as `repo` in src/evidence/schemas.ts.
const REPO = /^[a-z0-9-]+\/[a-z0-9._-]+$/;

/** "Owner/Repo.git" -> "owner/repo". `undefined` if it isn't exactly an owner and a repo. */
export function normalizeRepo(repo: string): string | undefined {
  const normalized = repo.toLowerCase().replace(/\.git$/, "");
  const valid =
    normalized.length <= 200 && REPO.test(normalized) && !/\/\.{1,2}$/.test(normalized);
  return valid ? normalized : undefined;
}

/**
 * The repo a git address names, for `https` and `ssh` addresses on github.com only.
 * Anything unusual gives `undefined`: a wrong match is worse than no match.
 */
export function repoFromGitUrl(address: string): string | undefined {
  // Rules out spaces, control characters, backslashes, escapes and look-alike letters.
  if (!/^[A-Za-z0-9:/@._-]+$/.test(address)) return undefined;

  const short = /^git@github\.com:([^:@]+)$/i.exec(address);
  if (short?.[1] !== undefined) return normalizeRepo(short[1]);

  const full = /^(?:https:\/\/|ssh:\/\/git@)github\.com\/([^:@]+?)\/?$/i.exec(address);
  return full?.[1] === undefined ? undefined : normalizeRepo(full[1]);
}

const gitSource = z.object({ source: z.enum(["url", "git", "git-subdir"]), url: z.string() });
const githubSource = z.object({ source: z.literal("github"), repo: z.string() });

/** The GitHub repo of a `github` or git source object. The other types don't name one. */
export function repoFromSource(source: unknown): string | undefined {
  const github = githubSource.safeParse(source);
  if (github.success) return normalizeRepo(github.data.repo);

  const git = gitSource.safeParse(source);
  if (!git.success) return undefined;
  const { source: type, url } = git.data;
  // Only git-subdir accepts the owner/repo short form.
  return repoFromGitUrl(url) ?? (type === "git-subdir" ? normalizeRepo(url) : undefined);
}

export interface MarketplaceOrigin {
  /** The marketplace's own repo, when it is a clone of a GitHub repo */
  repo: string | undefined;
  /** Whether `metadata.pluginRoot` is set, which allows bare folder names */
  hasPluginRoot: boolean;
}

/** The repo of one plugin, from the `source` of its entry in `marketplace.json`. */
export function repoFromPluginEntry(
  source: unknown,
  marketplace: MarketplaceOrigin,
): string | undefined {
  if (typeof source !== "string") return repoFromSource(source);
  const relative = source === "." || source.startsWith("./");
  const bareName = marketplace.hasPluginRoot && /^[A-Za-z0-9._-]+$/.test(source);
  const leaves = source.includes("\\") || source.split("/").includes("..");
  return (relative || bareName) && !leaves ? marketplace.repo : undefined;
}
