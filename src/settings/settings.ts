import path from "node:path";
import { z } from "zod";
import { readJson, resolveLinks } from "../discovery/files.js";
import { displayPath } from "../discovery/text.js";
import type { DiscoveryContext } from "../discovery/types.js";
import { parseModel, type UserModel } from "./model.js";
import { managedSettingsFiles, userSettingsFiles } from "./settings-files.js";

/**
 * What `scan` needs from Claude Code's settings. The files can hold secrets, so nothing else is
 * kept, and only `parseModel()`'s result is ever shown.
 */
export interface Settings {
  /** `undefined` when it isn't set, isn't a known kind of name, or can't be read */
  model: UserModel | undefined;
  /** For an id such as "ponytail@ponytail". `undefined` when the settings can't tell */
  isDisabled(pluginId: string): boolean | undefined;
  warnings: string[];
}

export interface SettingsOptions {
  /** `process.env` */
  env: Readonly<Record<string, string | undefined>>;
  managedDir: string;
  /** Administrator settings that can only be noticed, not read */
  unreadableManaged?: readonly string[];
}

/** One settings file. `undefined` for a value that isn't there, `null` if there's no telling. */
interface Layer {
  model: string | null | undefined;
  enabledPlugins: ReadonlyMap<string, unknown> | null;
}

const UNREADABLE: Layer = { model: null, enabledPlugins: null };

// Drops every other key at once. Zod's errors are never used, as they could describe the contents.
const fileSchema = z.object({
  model: z.unknown().optional(),
  enabledPlugins: z.unknown().optional(),
});
const pluginsSchema = z.record(z.string(), z.unknown());

export async function readSettings(
  ctx: DiscoveryContext,
  { env, managedDir, unreadableManaged = [] }: SettingsOptions,
): Promise<Settings> {
  const warnings: string[] = [];
  const cannotTell = "so your model and disabled plugins may not be shown.";

  const layers: Layer[] = [];
  const hidden = [path.join(ctx.configDir, "remote-settings.json"), ...unreadableManaged];
  const found = await Promise.all(hidden.map(resolveLinks));
  const managed = await managedSettingsFiles(managedDir);
  if (found.some(({ status }) => status !== "missing") || managed === undefined) {
    warnings.push(`An administrator manages Claude Code in a way dudcheck can't read, ${cannotTell}`);
    layers.push(UNREADABLE);
  }

  const seen = new Set<string>();
  for (const file of [...(managed ?? []), ...(await userSettingsFiles(ctx))]) {
    // The same file can be both the user's and the project's.
    const real = await resolveLinks(file);
    const key = real.status === "ok" ? real.value : file;
    if (seen.has(key)) continue;
    seen.add(key);
    const { layer, problem } = await readLayer(file);
    layers.push(layer);
    if (problem !== undefined) {
      warnings.push(`Couldn't read ${displayPath(file, ctx.homeDir)}, ${cannotTell} ${problem}`);
    }
  }

  return {
    model: findModel(env["ANTHROPIC_MODEL"], layers),
    isDisabled: (pluginId) => findDisabled(pluginId, layers),
    warnings,
  };
}

async function readLayer(file: string): Promise<{ layer: Layer; problem?: string }> {
  const read = await readJson(file);
  if (read.status === "missing") {
    return { layer: { model: undefined, enabledPlugins: new Map() } };
  }
  if (read.status === "bad") {
    return { layer: UNREADABLE, problem: `The reason: ${read.problem}` };
  }
  const whole = fileSchema.safeParse(read.value);
  if (!whole.success) return { layer: UNREADABLE, problem: "It isn't a settings file." };

  const { model, enabledPlugins = {} } = whole.data;
  const plugins = pluginsSchema.safeParse(enabledPlugins);
  const modelIsText = model === undefined || typeof model === "string";
  const layer: Layer = {
    model: modelIsText ? model : null,
    enabledPlugins: plugins.success ? new Map(Object.entries(plugins.data)) : null,
  };
  if (modelIsText && plugins.success) return { layer };
  return { layer, problem: 'Its "model" or "enabledPlugins" has an unknown format.' };
}

/** The highest file that sets the model decides, unless one above it can't be read. */
function findModel(
  fromEnvironment: string | undefined,
  layers: readonly Layer[],
): UserModel | undefined {
  // Claude Code puts this variable above every settings file.
  const setting = fromEnvironment || layers.find(({ model }) => model !== undefined)?.model;
  return typeof setting === "string" ? parseModel(setting) : undefined;
}

/** Like the model, but for each plugin on its own. */
function findDisabled(pluginId: string, layers: readonly Layer[]): boolean | undefined {
  for (const { enabledPlugins } of layers) {
    if (enabledPlugins === null) return undefined;
    if (enabledPlugins.has(pluginId)) return enabledPlugins.get(pluginId) === false;
  }
  return false;
}
