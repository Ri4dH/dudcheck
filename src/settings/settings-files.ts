import { stat } from "node:fs/promises";
import path from "node:path";
import { listFolder, readRegularFile } from "../discovery/files.js";
import { projectFolders } from "../discovery/skills.js";
import type { DiscoveryContext } from "../discovery/types.js";

const LOCAL_FILE = path.join(".claude", "settings.local.json");

/** The administrator's settings folder. See "Settings" in architecture.md for the sources. */
export function managedSettingsDir(platform: NodeJS.Platform): string {
  if (platform === "darwin") return "/Library/Application Support/ClaudeCode";
  if (platform === "win32") return "C:\\Program Files\\ClaudeCode";
  return "/etc/claude-code";
}

/** Administrator settings in a format dudcheck can't read. Only checked for existence. */
export function unreadableManagedFiles(platform: NodeJS.Platform, userName: string): string[] {
  if (platform !== "darwin") return [];
  const folder = "/Library/Managed Preferences";
  const file = "com.anthropic.claudecode.plist";
  return [path.join(folder, file), path.join(folder, path.basename(userName), file)];
}

/** The settings files of the user and the project, highest precedence first. */
export async function userSettingsFiles(ctx: DiscoveryContext): Promise<string[]> {
  return [
    ...(await localSettingsFiles(ctx)),
    path.join(ctx.projectDir, ".claude", "settings.json"),
    path.join(ctx.configDir, "settings.json"),
  ];
}

/** The administrator's files, highest precedence first. `undefined` if they can't be listed. */
export async function managedSettingsFiles(managedDir: string): Promise<string[] | undefined> {
  const dropIns = path.join(managedDir, "managed-settings.d");
  const list = await listFolder(dropIns);
  if (list.status === "bad" || (list.status === "ok" && list.value.truncated)) return undefined;
  const entries = list.status === "ok" ? list.value.entries : [];
  const names = entries
    .map(({ name }) => name)
    .filter((name) => name.endsWith(".json") && !name.startsWith("."));
  return [
    ...names.reverse().map((name) => path.join(dropIns, name)),
    path.join(managedDir, "managed-settings.json"),
  ];
}

/**
 * Claude Code keeps `settings.local.json` at the root of the repository, or of the main checkout
 * for a linked worktree. Older versions left it in the start folder, which is still read.
 */
async function localSettingsFiles(ctx: DiscoveryContext): Promise<string[]> {
  const inProject = path.join(ctx.projectDir, LOCAL_FILE);
  const root = await repositoryRoot(ctx);
  if (root === undefined) return [inProject];
  return [path.join(root, LOCAL_FILE), inProject];
}

async function repositoryRoot(ctx: DiscoveryContext): Promise<string | undefined> {
  // On Windows the file always stays beside the project's settings.json.
  if (process.platform === "win32") return undefined;
  const folder = (await projectFolders(ctx)).at(-1);
  if (folder === undefined) return undefined;
  const git = await readRegularFile(path.join(folder, ".git"), 4096);
  const pointer = git.status === "ok" ? git.value.toString("utf8").trim() : "";
  // Newer versions of Git can write a path relative to the worktree.
  const target = /^gitdir: (.+)$/.exec(pointer)?.[1];
  const resolved = target === undefined ? "" : path.resolve(folder, target);
  const root = /^(\/.+)\/\.git\/worktrees\/[^/]+$/.exec(resolved)?.[1] ?? folder;
  if (path.relative(root, ctx.homeDir) === "") return undefined;
  const owned = await Promise.all([root, path.join(root, ".git"), path.join(root, ".claude")].map(isOwn));
  return owned.every(Boolean) ? root : undefined;
}

/** Claude Code ignores a repository that belongs to someone else. A missing folder is fine. */
async function isOwn(target: string): Promise<boolean> {
  try {
    return (await stat(target)).uid === process.getuid?.();
  } catch {
    return true;
  }
}
