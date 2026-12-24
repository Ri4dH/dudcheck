import { createHash } from "node:crypto";

/**
 * Identifies a skill by the raw bytes of its SKILL.md, as `sha256:<hex>`.
 * Pass the file's bytes, never decoded text: decoding can change them.
 */
export function contentHash(skillFile: Uint8Array): string {
  return `sha256:${createHash("sha256").update(skillFile).digest("hex")}`;
}
