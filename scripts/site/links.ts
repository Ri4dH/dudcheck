import { HOME_URL } from "../../src/cli/context.js";
import { INDEX_URL } from "../../src/evidence/index-store.js";
import type { Evidence, PluginEntry } from "../../src/evidence/schemas.js";

/** Where the site is served, with a slash at the end. The index is in its top folder. */
export const SITE_URL = new URL(".", INDEX_URL).href;
export const INDEX_FILE = INDEX_URL.slice(SITE_URL.length);

/** These become safe paths in `writeSite()`, which checks them. */
export const pluginPage = (id: string) => `plugins/${id}.html`;
export const badgeFile = (id: string) => `badges/${id}.svg`;

/**
 * The address of a file in a GitHub repo. `undefined` for any path that could lead somewhere else,
 * such as one with "..".
 */
export function fileUrl(repoUrl: string, ref: string, file: string): string | undefined {
  const parts = file.split("/");
  if (parts.some((part) => part === "" || part === "." || part === "..")) return undefined;
  return `${repoUrl}/blob/${ref}/${parts.map(encodeURIComponent).join("/")}`;
}

/** For relative links in the repo's own Markdown files. */
export function repoFileUrl(href: string): string | undefined {
  const [file = "", anchor] = href.split("#");
  const url = fileUrl(HOME_URL, "main", file);
  return url === undefined || anchor === undefined
    ? url
    : `${url}#${encodeURIComponent(anchor)}`;
}

const GITHUB_REPO = /^https:\/\/github\.com\/[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/;

/** The exact file a study's numbers came from, if the study is a GitHub repo. */
export function sourceFileUrl({
  url,
  sourceCommit,
  sourceFile,
}: Pick<Evidence["study"], "url" | "sourceCommit" | "sourceFile">): string | undefined {
  if (sourceCommit === null || sourceFile === null || !GITHUB_REPO.test(url)) return undefined;
  return fileUrl(url, sourceCommit, sourceFile);
}

/** The plugin's code as it was tested, if it is on GitHub. */
export const testedCodeUrl = ({ homepage, repo }: PluginEntry, commit: string) =>
  homepage.startsWith("https://github.com/")
    ? `https://github.com/${repo}/tree/${commit}`
    : undefined;
