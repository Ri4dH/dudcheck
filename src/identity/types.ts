export type Match =
  | { kind: "exact"; pluginId: string }
  | { kind: "possible"; pluginIds: string[] }
  | { kind: "none" };

/** Whether the installed copy is the one the evidence tested. "unknown": can't be compared */
export type VersionComparison = "same" | "different" | "unknown";
