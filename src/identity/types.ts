export type Match =
  | { kind: "exact"; pluginId: string }
  /** The plugin comes from the entry's repo, but the study tested something else there */
  | { kind: "not-tested"; pluginId: string; reason: string }
  | { kind: "possible"; pluginIds: string[] }
  | { kind: "none" };

/**
 * Whether the installed copy is the one the evidence tested. "same" means the same commit.
 * "same-version": the installed commit isn't recorded, and authors can change code without
 * changing the version. "unknown": can't be compared.
 */
export type VersionComparison = "same" | "same-version" | "different" | "unknown";
