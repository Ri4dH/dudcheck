import type { EvidenceIndex } from "./schemas.js";

export interface IndexStore {
  load(opts: { offline: boolean }): Promise<EvidenceIndex>;
}
