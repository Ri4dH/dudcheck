import path from "node:path";
import { listFolder, resolveInside } from "./files.js";
import { readPluginManifest } from "./plugin-manifest.js";
import { readSkillFolder } from "./skill-folder.js";
import { displayPath, isPlainName, shortList } from "./text.js";
import type {
  DiscoveredPlugin,
  DiscoveryContext,
  DiscoveryResult,
  DiscoverySource,
} from "./types.js";

// Claude Code downloads the skills and plugins of a claude.ai account to
// `<kind>/synced/<account>/<name>/`. The account folder is named after account ids, so it must
// never appear in a warning.

/** Skills synced from claude.ai: `skills/synced/<account>/<name>/SKILL.md`. */
export const syncedSkills: DiscoverySource = {
  id: "synced-skills",
  discover: (ctx) =>
    forEachAccount(ctx, "skills", (folder, label) =>
      readSkillFolder(ctx, folder, {
        scope: "other",
        outsideLinks: "refuse",
        plugins: false,
        label,
      }),
    ),
};

/** Plugins synced from claude.ai: `plugins/synced/<account>/<name>/`. */
export const syncedPlugins: DiscoverySource = {
  id: "synced-plugins",
  discover: (ctx) => forEachAccount(ctx, "plugins", readSyncedPlugins),
};

async function forEachAccount(
  ctx: DiscoveryContext,
  kind: "skills" | "plugins",
  read: (folder: string, label: string) => Promise<DiscoveryResult>,
): Promise<DiscoveryResult> {
  // CLAUDE_CODE_PLUGIN_CACHE_DIR doesn't move this folder, so it isn't in `ctx.pluginsDir`.
  const synced = path.join(ctx.configDir, kind, "synced");
  const label = displayPath(synced, ctx.homeDir);
  const result: DiscoveryResult = { plugins: [], warnings: [] };
  const list = await listFolder(synced);
  if (list.status === "missing") return result;
  if (list.status === "bad") {
    return { plugins: [], warnings: [`Couldn't read ${label}: ${list.problem}`] };
  }
  for (const entry of list.value.entries) {
    if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
    const { plugins, warnings } = await read(path.join(synced, entry.name), `${label}/<account>`);
    result.plugins.push(...plugins);
    result.warnings.push(...warnings);
  }
  return result;
}

async function readSyncedPlugins(folder: string, label: string): Promise<DiscoveryResult> {
  const plugins: DiscoveredPlugin[] = [];
  const warnings: string[] = [];
  const refused: string[] = [];
  const list = await listFolder(folder);
  if (list.status === "missing") return { plugins, warnings };
  if (list.status === "bad") {
    return { plugins, warnings: [`Couldn't read ${label}: ${list.problem}`] };
  }

  for (const entry of list.value.entries) {
    const isLink = entry.isSymbolicLink();
    if (entry.name.startsWith(".") || !(entry.isDirectory() || isLink)) continue;
    const real = await resolveInside(folder, path.join(folder, entry.name));
    if (real.status === "outside" || !isPlainName(entry.name)) {
      refused.push(entry.name);
      continue;
    }
    if (real.status !== "ok") continue;
    const manifest = await readPluginManifest(real.value);
    if (manifest.status === "bad") {
      warnings.push(
        `Couldn't read ${label}/${entry.name}/.claude-plugin/plugin.json: ${manifest.problem}`,
      );
    }
    // The manifest is optional, and the folder has the plugin's name too.
    const { name = entry.name, version } = manifest.status === "ok" ? manifest.value : {};
    plugins.push({
      name,
      marketplace: "synced",
      kind: "plugin",
      scope: "other",
      ...(version !== undefined && { version }),
    });
  }
  if (refused.length > 0) {
    warnings.push(
      `Skipped entries in ${label} with unsafe names, or links that lead outside it: ` +
        `${shortList(refused)}. Check where they came from.`,
    );
  }
  if (list.value.truncated) {
    warnings.push(`${label} has too many entries, so some were skipped. Remove unused ones.`);
  }
  return { plugins, warnings };
}
