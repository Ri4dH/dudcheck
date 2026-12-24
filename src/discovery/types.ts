export interface DiscoveredPlugin {
  /** "ponytail" */
  name: string;
  /** "ponytail" in "ponytail@ponytail" */
  marketplace?: string;
  /** "owner/repo", lower case, when known */
  sourceRepo?: string;
  version?: string;
  kind: "plugin" | "skill";
  scope: "user" | "project" | "other";
  /** From `contentHash()`. Standalone skills only */
  contentHash?: string;
}

export interface DiscoveryContext {
  /** `CLAUDE_CONFIG_DIR` if set, else `~/.claude` */
  configDir: string;
  /** Project to check for project-level plugins and skills */
  projectDir: string;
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
