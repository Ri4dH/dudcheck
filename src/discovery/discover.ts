import path from "node:path";
import { installedPlugins } from "./installed-plugins.js";
import { projectSkills, userSkills } from "./skills.js";
import { syncedPlugins, syncedSkills } from "./synced.js";
import type {
  DiscoveredPlugin,
  DiscoveryContext,
  DiscoveryResult,
  DiscoverySource,
} from "./types.js";

const MAX_WARNINGS_PER_SOURCE = 20;

export const DISCOVERY_SOURCES: readonly DiscoverySource[] = [
  installedPlugins,
  syncedPlugins,
  userSkills,
  projectSkills,
  syncedSkills,
];

export interface ContextInput {
  /** `process.env` */
  env: Readonly<Record<string, string | undefined>>;
  /** `os.homedir()` */
  homeDir: string;
  /** `process.cwd()` */
  cwd: string;
  /** Value of `--path`. Default: `cwd` */
  projectDir?: string;
}

export function createDiscoveryContext(input: ContextInput): DiscoveryContext {
  const { env, homeDir, cwd, projectDir = "." } = input;
  const configDir = path.resolve(cwd, env["CLAUDE_CONFIG_DIR"] || path.join(homeDir, ".claude"));
  // Claude Code expands `~` in this variable.
  const cacheDir = env["CLAUDE_CODE_PLUGIN_CACHE_DIR"]?.replace(/^~(?=$|[/\\])/, () => homeDir);
  return {
    configDir,
    pluginsDir: path.resolve(cwd, cacheDir || path.join(configDir, "plugins")),
    projectDir: path.resolve(cwd, projectDir),
    homeDir,
  };
}

/**
 * Runs every source and merges the results. Never throws: if a source fails, the others still
 * count. The order doesn't depend on the file system.
 */
export async function discoverPlugins(
  ctx: DiscoveryContext,
  sources: readonly DiscoverySource[] = DISCOVERY_SOURCES,
): Promise<DiscoveryResult> {
  const results = await Promise.all(sources.map((source) => runSource(source, ctx)));
  return {
    plugins: mergePlugins(results.flatMap(({ plugins }) => plugins)),
    warnings: [...new Set(results.flatMap(({ warnings }) => warnings))],
  };
}

async function runSource(source: DiscoverySource, ctx: DiscoveryContext): Promise<DiscoveryResult> {
  try {
    const { plugins, warnings } = await source.discover(ctx);
    const hidden = warnings.length - MAX_WARNINGS_PER_SOURCE;
    if (hidden <= 0) return { plugins, warnings };
    const shown = warnings.slice(0, MAX_WARNINGS_PER_SOURCE);
    return { plugins, warnings: [...shown, `${String(hidden)} more problems in ${source.id}.`] };
  } catch {
    // The error's own text can hold full paths, so it isn't shown.
    const warning =
      `Couldn't check ${source.id}: an unexpected error in dudcheck. ` +
      "Update dudcheck, or report it. The rest was still checked.";
    return { plugins: [], warnings: [warning] };
  }
}

const SCOPE_ORDER = ["user", "project", "other"] as const;

/** Everything except the scope, so that one copy installed in two scopes gives one row. */
const sortKey = (plugin: DiscoveredPlugin) =>
  JSON.stringify([
    plugin.name,
    plugin.kind,
    plugin.marketplace ?? "",
    plugin.version ?? "",
    plugin.commit ?? "",
    plugin.sourceRepo ?? "",
    plugin.manifestName ?? "",
    plugin.contentHash ?? "",
  ]);

function mergePlugins(plugins: readonly DiscoveredPlugin[]): DiscoveredPlugin[] {
  const merged = new Map<string, DiscoveredPlugin>();
  for (const scope of SCOPE_ORDER) {
    for (const plugin of plugins) {
      const key = sortKey(plugin);
      if (plugin.scope === scope && !merged.has(key)) merged.set(key, plugin);
    }
  }
  return [...merged].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, plugin]) => plugin);
}
