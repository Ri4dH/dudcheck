export interface DiscoveredPlugin {
  /** "ponytail" */
  name: string;
  /**
   * The name in the plugin's own manifest, when it differs from `name`. A marketplace can list a
   * plugin under any name, so this one decides an exact match.
   */
  manifestName?: string;
  /** "ponytail" in "ponytail@ponytail". Claude Code reserves "synced" and "skills-dir" */
  marketplace?: string;
  /** "owner/repo", lower case, when known */
  sourceRepo?: string;
  version?: string;
  /** Installed commit: 40 hex digits, or the first 12 when that is all Claude Code recorded */
  commit?: string;
  kind: "plugin" | "skill";
  /** "other": synced from claude.ai, or installed by an administrator */
  scope: "user" | "project" | "other";
  /** From `contentHash()`. Standalone skills only */
  contentHash?: string;
}

/** Build it with `createDiscoveryContext()`. All paths are absolute. */
export interface DiscoveryContext {
  /** `CLAUDE_CONFIG_DIR` if set, else `~/.claude` */
  configDir: string;
  /** `CLAUDE_CODE_PLUGIN_CACHE_DIR` if set, else `plugins` in `configDir` */
  pluginsDir: string;
  /** Project to check for project-level plugins and skills */
  projectDir: string;
  /** Only used to shorten paths to `~` in warnings */
  homeDir: string;
}

export interface DiscoveryResult {
  plugins: DiscoveredPlugin[];
  /** Unreadable or unknown files; never thrown */
  warnings: string[];
}

export interface DiscoverySource {
  readonly id: string;
  discover(ctx: DiscoveryContext): Promise<DiscoveryResult>;
}
