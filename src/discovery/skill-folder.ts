import path from "node:path";
import { contentHash } from "../evidence/content-hash.js";
import { listFolder, readRegularFile, resolveInside, resolveLinks } from "./files.js";
import { readPluginManifest } from "./plugin-manifest.js";
import { displayPath, isInside, isPlainName, shortList } from "./text.js";
import type { DiscoveredPlugin, DiscoveryContext, DiscoveryResult } from "./types.js";

const MAX_SKILL_BYTES = 1024 * 1024;

export interface SkillFolderOptions {
  scope: DiscoveredPlugin["scope"];
  /**
   * Claude Code follows links to skill folders elsewhere on disk, so for the user's own folders
   * dudcheck does too, and says so. Downloaded folders have no reason to contain any.
   */
  outsideLinks: "follow" | "refuse";
  /** Whether a folder with a plugin manifest counts as a plugin named `<name>@skills-dir` */
  plugins: boolean;
  /** Shown in warnings instead of the path */
  label?: string;
}

/** Reads every `<name>/SKILL.md` in a folder of skills. */
export async function readSkillFolder(
  ctx: DiscoveryContext,
  folder: string,
  options: SkillFolderOptions,
): Promise<DiscoveryResult> {
  const label = options.label ?? displayPath(folder, ctx.homeDir);
  const root = await resolveLinks(folder);
  const list = root.status === "ok" ? await listFolder(root.value) : root;
  if (root.status !== "ok" || list.status === "missing") return { plugins: [], warnings: [] };
  if (list.status === "bad") {
    return { plugins: [], warnings: [`Couldn't read ${label}: ${list.problem}`] };
  }

  const plugins: DiscoveredPlugin[] = [];
  const warnings: string[] = [];
  const followed: string[] = [];
  const refused: string[] = [];
  const unusable: string[] = [];

  for (const entry of list.value.entries) {
    const { name } = entry;
    // Claude Code reserves "synced" for downloads. Names with a dot hold other tools' files.
    if (name.startsWith(".") || name.toLowerCase() === "synced") continue;
    if (!entry.isDirectory() && !entry.isSymbolicLink()) continue;
    const real = await resolveLinks(path.join(root.value, name));
    if (real.status !== "ok") continue;
    const outside = !isInside(root.value, real.value);
    if (outside && options.outsideLinks === "refuse") {
      refused.push(name);
      continue;
    }

    const skill = await readSkill(real.value, name, options);
    if (skill.status === "missing") continue;
    if (!isPlainName(name) || name.includes("<")) {
      unusable.push(name);
      continue;
    }
    if (skill.warning !== undefined) warnings.push(`Couldn't read ${label}/${skill.warning}`);
    if (skill.plugin === undefined) continue;
    plugins.push(skill.plugin);
    if (outside) followed.push(name);
  }

  if (followed.length > 0) {
    warnings.push(
      `${label} has links to folders elsewhere: ${shortList(followed)}. ` +
        "They were included, because Claude Code loads them too.",
    );
  }
  if (refused.length > 0) {
    warnings.push(
      `Skipped links in ${label} that lead outside it: ${shortList(refused)}. ` +
        "Check where they came from.",
    );
  }
  if (unusable.length > 0) {
    warnings.push(
      `Skipped folders in ${label} whose names have hidden or unsafe characters: ` +
        `${shortList(unusable)}. Claude Code doesn't load them either. Rename or remove them.`,
    );
  }
  if (list.value.truncated) {
    warnings.push(`${label} has too many entries, so some were skipped. Remove unused ones.`);
  }
  return { plugins, warnings };
}

type SkillResult =
  | { status: "missing" }
  /** `warning` starts with the path inside the folder of skills */
  | { status: "found"; plugin?: DiscoveredPlugin; warning?: string };

async function readSkill(
  folder: string,
  folderName: string,
  { scope, plugins }: SkillFolderOptions,
): Promise<SkillResult> {
  let warning: string | undefined;
  if (plugins) {
    const manifest = await readPluginManifest(folder);
    if (manifest.status === "ok") {
      const { name = folderName, version } = manifest.value;
      const plugin: DiscoveredPlugin = { name, marketplace: "skills-dir", kind: "plugin", scope };
      if (version !== undefined) plugin.version = version;
      return { status: "found", plugin };
    }
    if (manifest.status === "bad") {
      warning = `${folderName}/.claude-plugin/plugin.json: ${manifest.problem}`;
    }
  }

  // With a broken manifest, Claude Code still loads the folder's SKILL.md as a plain skill.
  const file = await resolveInside(folder, path.join(folder, "SKILL.md"));
  const read = file.status === "ok" ? await readRegularFile(file.value, MAX_SKILL_BYTES) : file;
  if (read.status === "missing") {
    return warning === undefined ? read : { status: "found", warning };
  }
  if (read.status !== "ok") {
    const problem =
      read.status === "bad" ? read.problem : "it is a link to a file outside the skill's folder.";
    return { status: "found", warning: `${folderName}/SKILL.md: ${problem}` };
  }
  const plugin: DiscoveredPlugin = {
    name: skillName(read.value) ?? folderName,
    kind: "skill",
    scope,
    contentHash: contentHash(read.value),
  };
  return { status: "found", plugin, ...(warning !== undefined && { warning }) };
}

/**
 * The `name` in the frontmatter, which Claude Code prefers over the folder name.
 * Reads only a plain or quoted value on one line. For anything else, use the folder name.
 */
export function skillName(skillFile: Uint8Array): string | undefined {
  const lines = new TextDecoder().decode(skillFile).split(/\r?\n/);
  if (lines[0]?.trimEnd() !== "---") return undefined;
  const end = lines.findIndex((line, index) => index > 0 && line.trimEnd() === "---");
  const line = lines.slice(1, Math.max(end, 1)).find((text) => /^name\s*:/.test(text));
  const value = line?.slice(line.indexOf(":") + 1).trim() ?? "";

  const quoted = /^(["'])([^"'\\]*)\1(?:\s+#.*)?$/.exec(value);
  const plain = /^[^\s"'#&*!|>%@`[\]{},?:-][^"\\]*$/.test(value) && !/:\s|:$/.test(value);
  const name = quoted?.[2] ?? (plain ? value.replace(/\s+#.*$/, "") : undefined);
  return name !== undefined && isPlainName(name) ? name : undefined;
}
