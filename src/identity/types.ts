export type Match =
  | { kind: "exact"; pluginId: string }
  | { kind: "possible"; pluginIds: string[] }
  | { kind: "none" };
