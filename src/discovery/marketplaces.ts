import path from "node:path";
import { z } from "zod";
import { readJson, resolveInside } from "./files.js";
import { repoFromPluginEntry, repoFromSource } from "./github.js";
import { cleanText, displayPath } from "./text.js";
import type { DiscoveryContext } from "./types.js";

const DEFAULT_MANIFEST = ".claude-plugin/marketplace.json";

const marketplaceSchema = z.object({
  source: z.looseObject({ source: z.string(), path: z.string().optional().catch(undefined) }),
  installLocation: z.string(),
});
type Marketplace = z.infer<typeof marketplaceSchema>;

const manifestSchema = z.object({
  metadata: z.object({ pluginRoot: z.string().optional() }).optional().catch(undefined),
  plugins: z.array(z.unknown()),
});
const manifestEntrySchema = z.object({ name: z.string(), source: z.unknown() });

/** Entry name -> repo. `undefined` when the entry doesn't name a GitHub repo. */
type PluginRepos = ReadonlyMap<string, string | undefined>;
const NOTHING: PluginRepos = new Map();

export interface MarketplaceLookup {
  /** The repo that holds the plugin itself, which can differ from the marketplace's repo. */
  repoOf(marketplace: string, plugin: string): Promise<string | undefined>;
  readonly warnings: string[];
}

/** Reads `known_marketplaces.json`, then each marketplace's own list when it is first needed. */
export async function openMarketplaces(ctx: DiscoveryContext): Promise<MarketplaceLookup> {
  const warnings: string[] = [];
  const known = await readKnownMarketplaces(ctx, warnings);
  const loaded = new Map<string, Promise<PluginRepos>>();

  return {
    warnings,
    async repoOf(marketplace, plugin) {
      const entry = known.get(marketplace);
      if (entry === undefined) return undefined;
      const repos = loaded.get(marketplace) ?? readManifest(ctx, marketplace, entry, warnings);
      loaded.set(marketplace, repos);
      return (await repos).get(plugin);
    },
  };
}

async function readKnownMarketplaces(
  ctx: DiscoveryContext,
  warnings: string[],
): Promise<Map<string, Marketplace>> {
  const file = path.join(ctx.pluginsDir, "known_marketplaces.json");
  const known = new Map<string, Marketplace>();
  const effect = "Plugins can only be matched by name until it is fixed.";
  const read = await readJson(file);
  if (read.status === "missing") return known;
  if (read.status === "bad") {
    warnings.push(`Couldn't read ${displayPath(file, ctx.homeDir)}: ${read.problem} ${effect}`);
    return known;
  }
  const whole = z.record(z.string(), z.unknown()).safeParse(read.value);
  if (!whole.success) {
    warnings.push(
      `Couldn't read ${displayPath(file, ctx.homeDir)}: it isn't a list of marketplaces. ${effect}`,
    );
    return known;
  }
  // A bad entry only matters if an installed plugin needs it. That plugin then has no repo.
  for (const [name, value] of Object.entries(whole.data)) {
    const entry = marketplaceSchema.safeParse(value);
    if (entry.success) known.set(name, entry.data);
  }
  return known;
}

async function readManifest(
  ctx: DiscoveryContext,
  name: string,
  { source, installLocation }: Marketplace,
  warnings: string[],
): Promise<PluginRepos> {
  // These stay where the user keeps them, outside Claude Code's folder, so they aren't read.
  if (source.source === "file" || source.source === "directory") return NOTHING;

  const shownName = cleanText(name);
  const fail = (problem: string) => {
    warnings.push(
      `Couldn't check where plugins from the marketplace ${shownName} come from: ${problem} ` +
        "Until then they can only be matched by name.",
    );
    return NOTHING;
  };
  const update = "Update the marketplace in Claude Code.";

  const location = await resolveInside(path.join(ctx.pluginsDir, "marketplaces"), installLocation);
  if (location.status === "outside") {
    return fail(`its recorded folder is outside Claude Code's marketplaces folder. ${update}`);
  }
  if (location.status === "missing") return fail(`its folder is missing. ${update}`);
  if (location.status === "bad") return fail(location.problem);

  // A marketplace added by URL can be a single downloaded file.
  let file = location.value;
  if (!file.endsWith(".json")) {
    const manifest = await resolveInside(file, path.join(file, source.path ?? DEFAULT_MANIFEST));
    if (manifest.status === "outside") return fail(`its list is outside its folder. ${update}`);
    if (manifest.status === "missing") return fail(`its list of plugins is missing. ${update}`);
    if (manifest.status === "bad") return fail(manifest.problem);
    file = manifest.value;
  }

  const read = await readJson(file);
  if (read.status === "missing") return fail(`its list of plugins is missing. ${update}`);
  if (read.status === "bad") return fail(`${displayPath(file, ctx.homeDir)}: ${read.problem}`);
  const manifest = manifestSchema.safeParse(read.value);
  if (!manifest.success) return fail(`its list of plugins has an unknown format. ${update}`);

  const origin = {
    repo: repoFromSource(source.source === "url" ? undefined : source),
    hasPluginRoot: manifest.data.metadata?.pluginRoot !== undefined,
  };
  const repos = new Map<string, string | undefined>();
  for (const value of manifest.data.plugins) {
    const entry = manifestEntrySchema.safeParse(value);
    if (!entry.success) continue;
    const { name: plugin, source: pluginSource } = entry.data;
    // If a name is listed twice, there is no telling which one was installed.
    const repo = repos.has(plugin) ? undefined : repoFromPluginEntry(pluginSource, origin);
    repos.set(plugin, repo);
  }
  return repos;
}
