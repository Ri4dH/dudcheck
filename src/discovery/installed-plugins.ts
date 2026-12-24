import path from "node:path";
import { z } from "zod";
import { readJson, resolveInside, resolveLinks } from "./files.js";
import { type MarketplaceLookup, openMarketplaces } from "./marketplaces.js";
import { readPluginManifest, usableVersion } from "./plugin-manifest.js";
import { cleanText, displayPath, shortList } from "./text.js";
import type {
  DiscoveredPlugin,
  DiscoveryContext,
  DiscoveryResult,
  DiscoverySource,
} from "./types.js";

const FULL_COMMIT = /^[0-9a-f]{40}$/;
// Claude Code's version for a plugin without one. The letter rules out dates like 202612240930.
const SHORT_COMMIT = /^(?=.*[a-f])[0-9a-f]{12}$/;
const PLUGIN_ID = /^([a-z0-9][a-z0-9._-]{0,99})@([a-z0-9][a-z0-9._-]{0,99})$/i;

const optionalText = z.string().optional().catch(undefined);
const recordFields = {
  installPath: optionalText,
  version: optionalText,
  gitCommitSha: optionalText,
  projectPath: optionalText,
};
// Version 1 had one record per plugin, always for the user. Version 2 has a list, with scopes.
const recordV1 = z.object(recordFields).transform((record) => ({ ...record, scope: "user" }));
const recordV2 = z.object({ ...recordFields, scope: z.string() });
type InstallRecord = z.infer<typeof recordV2>;

const fileSchema = z.object({ version: z.unknown().optional(), plugins: z.unknown().optional() });
const pluginsSchema = z.record(z.string(), z.unknown());

/** Plugins installed from a marketplace: `plugins/installed_plugins.json`. */
export const installedPlugins: DiscoverySource = {
  id: "installed-plugins",
  async discover(ctx) {
    const file = path.join(ctx.pluginsDir, "installed_plugins.json");
    const fail = (problem: string): DiscoveryResult => ({
      plugins: [],
      warnings: [`Couldn't read ${displayPath(file, ctx.homeDir)}: ${problem}`],
    });

    const read = await readJson(file);
    if (read.status === "missing") return { plugins: [], warnings: [] };
    if (read.status === "bad") return fail(read.problem);
    const whole = fileSchema.safeParse(read.value);
    if (!whole.success) return fail("it isn't a list of plugins. Update dudcheck, or report it.");
    const { version } = whole.data;
    if (version !== 1 && version !== 2) {
      const shown = version === undefined ? "(none)" : cleanText(JSON.stringify(version));
      return fail(`unknown version ${shown}. Update dudcheck, or report it.`);
    }
    const plugins = pluginsSchema.safeParse(whole.data.plugins);
    if (!plugins.success) return fail("it isn't a list of plugins. Update dudcheck, or report it.");

    return readRecords(ctx, file, version, Object.entries(plugins.data));
  },
};

async function readRecords(
  ctx: DiscoveryContext,
  file: string,
  version: 1 | 2,
  entries: [string, unknown][],
): Promise<DiscoveryResult> {
  const marketplaces = await openMarketplaces(ctx);
  const realProject = await resolveLinks(ctx.projectDir);
  const projects = [ctx.projectDir, realProject.status === "ok" ? realProject.value : ""];
  const found: DiscoveredPlugin[] = [];
  const skipped = new Set<string>();

  for (const [id, value] of entries) {
    const [, name, marketplace] = PLUGIN_ID.exec(id) ?? [];
    const values = version === 1 ? [value] : Array.isArray(value) ? (value as unknown[]) : [];
    if (name === undefined || marketplace === undefined || values.length === 0) {
      skipped.add(id);
      continue;
    }
    for (const item of values) {
      const record = (version === 1 ? recordV1 : recordV2).safeParse(item);
      if (!record.success) skipped.add(id);
      else if (appliesTo(record.data, projects)) {
        found.push(await describe(ctx, name, marketplace, record.data, marketplaces));
      }
    }
  }

  const warnings = [...marketplaces.warnings];
  if (skipped.size > 0) {
    warnings.push(
      `Skipped entries in ${displayPath(file, ctx.homeDir)} that couldn't be understood: ` +
        `${shortList([...skipped])}. Update dudcheck, or report it.`,
    );
  }
  return { plugins: found, warnings };
}

/** Like Claude Code, uses a project's plugins only in that exact folder. */
function appliesTo({ scope, projectPath }: InstallRecord, projects: string[]): boolean {
  if (scope !== "project" && scope !== "local") return true;
  // Compares text only: `projectPath` comes from the file, so it is never opened.
  return (
    projectPath !== undefined &&
    path.isAbsolute(projectPath) &&
    projects.some((project) => project !== "" && path.relative(projectPath, project) === "")
  );
}

function toScope(recorded: string): DiscoveredPlugin["scope"] {
  if (recorded === "user") return "user";
  return recorded === "project" || recorded === "local" ? "project" : "other";
}

async function describe(
  ctx: DiscoveryContext,
  name: string,
  marketplace: string,
  record: InstallRecord,
  marketplaces: MarketplaceLookup,
): Promise<DiscoveredPlugin> {
  const plugin: DiscoveredPlugin = {
    name,
    marketplace,
    kind: "plugin",
    scope: toScope(record.scope),
  };
  const sourceRepo = await marketplaces.repoOf(marketplace, name);
  if (sourceRepo !== undefined) plugin.sourceRepo = sourceRepo;
  const version = usableVersion(record.version);
  if (version !== undefined) plugin.version = version;
  const commit = installedCommit(record, sourceRepo);
  if (commit !== undefined) plugin.commit = commit;

  // Without a readable manifest, the marketplace's name for the plugin is all there is.
  const folder =
    record.installPath === undefined
      ? undefined
      : await resolveInside(path.join(ctx.pluginsDir, "cache"), record.installPath);
  if (folder?.status === "ok") {
    const manifest = await readPluginManifest(folder.value);
    const manifestName = manifest.status === "ok" ? manifest.value.name : undefined;
    if (manifestName !== undefined && manifestName !== name) plugin.manifestName = manifestName;
  }
  return plugin;
}

function installedCommit(
  { gitCommitSha, version }: InstallRecord,
  sourceRepo: string | undefined,
): string | undefined {
  const recorded = gitCommitSha?.toLowerCase();
  const full = recorded !== undefined && FULL_COMMIT.test(recorded) ? recorded : undefined;
  // For other kinds of source, 12 hex digits are a checksum and not a commit.
  if (sourceRepo === undefined || version === undefined || !SHORT_COMMIT.test(version)) return full;
  // Claude Code before 2.1.280 could leave the old commit in place after an update.
  return full?.startsWith(version) ? full : version;
}
