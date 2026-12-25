import path from "node:path";
import { z } from "zod";
import { type Outcome, readJson, resolveInside } from "./files.js";
import { isPlainName } from "./text.js";

const manifestSchema = z.object({
  name: z.string().optional().catch(undefined),
  version: z.string().optional().catch(undefined),
});

export interface PluginManifest {
  name?: string;
  version?: string;
}

/** `undefined` for text that isn't a usable version, and for Claude Code's own "unknown". */
export function usableVersion(version: string | undefined): string | undefined {
  return version !== undefined && isPlainName(version) && version !== "unknown"
    ? version
    : undefined;
}

/**
 * Reads the name and version from `.claude-plugin/plugin.json`. The manifest also has a
 * `repository`, which is ignored on purpose: nobody checks it, and copies of a plugin keep it.
 */
export async function readPluginManifest(folder: string): Promise<Outcome<PluginManifest>> {
  const file = await resolveInside(folder, path.join(folder, ".claude-plugin", "plugin.json"));
  if (file.status === "outside") {
    return { status: "bad", problem: "it is a link to a file outside the plugin." };
  }
  if (file.status !== "ok") return file;
  const read = await readJson(file.value);
  if (read.status !== "ok") return read;
  const parsed = manifestSchema.safeParse(read.value);
  if (!parsed.success) return { status: "bad", problem: "it isn't a plugin manifest." };

  const manifest: PluginManifest = {};
  const { name } = parsed.data;
  // The characters Claude Code doesn't allow in a plugin name.
  if (name !== undefined && isPlainName(name) && !/[\s@:/\\]/.test(name)) manifest.name = name;
  const version = usableVersion(parsed.data.version);
  if (version !== undefined) manifest.version = version;
  return { status: "ok", value: manifest };
}
