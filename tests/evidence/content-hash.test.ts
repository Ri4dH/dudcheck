import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contentHash } from "../../src/evidence/content-hash.js";

const bytes = (text: string) => new TextEncoder().encode(text);

describe("contentHash", () => {
  it("is sha256:<hex> of the bytes", () => {
    // Published SHA-256 test vectors.
    expect(contentHash(bytes(""))).toBe(
      "sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    );
    expect(contentHash(bytes("abc"))).toBe(
      "sha256:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("hashes raw bytes: line endings, a BOM and invalid UTF-8 all count", () => {
    const variants = [
      bytes("a\nb"),
      bytes("a\r\nb"),
      bytes("﻿a\nb"),
      Uint8Array.of(0xff),
      Uint8Array.of(0xfe),
    ];
    expect(new Set(variants.map(contentHash)).size).toBe(variants.length);
  });

  it("only hashes the given view of a larger buffer", () => {
    expect(contentHash(bytes("xabcx").subarray(1, 4))).toBe(contentHash(bytes("abc")));
  });

  it("gives the same hash for a checked-out file on every system", () => {
    const file = readFileSync(new URL("../fixtures/content-hash/SKILL.md", import.meta.url));
    expect(file.includes("\r")).toBe(false);
    expect(contentHash(file)).toBe(
      "sha256:8434f7266eb8d36f925b3430a58c267ab2fad287d5827fb9df4bfdac0b1cffd1",
    );
  });
});
