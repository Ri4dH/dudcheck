import { describe, expect, it } from "vitest";
import { compareText, formatJson, MAX_FILE_BYTES, parseJson } from "../../scripts/lib/json-file.js";

const bytes = (text: string) => new TextEncoder().encode(text);

describe("parseJson", () => {
  it("reads JSON", () => {
    expect(parseJson(bytes('{ "a": [1, "b:c\\"d"], "e": { "a": null } }'))).toEqual({
      a: [1, 'b:c"d'],
      e: { a: null },
    });
  });

  it.each([
    ["invalid JSON", bytes('{ "a": 1, }'), /isn't valid JSON/],
    ["an empty file", bytes(""), /isn't valid JSON/],
    ["invalid UTF-8", Uint8Array.of(0x22, 0xff, 0x22), /isn't valid UTF-8/],
    ["a byte order mark", bytes("﻿{}"), /byte order mark/],
    ["a key given twice", bytes('{ "ratio": 1.2, "ratio": 0.8 }'), /same key twice/],
    ["a nested key given twice", bytes('[{ "a": { "b": 1, "\\u0062": 2 } }]'), /same key twice/],
    ["a file over the limit", new Uint8Array(MAX_FILE_BYTES + 1), /too large/],
  ])("rejects %s", (_name, input, message) => {
    expect(() => parseJson(input)).toThrow(message);
  });
});

describe("formatJson", () => {
  it("uses two spaces, LF and a final newline", () => {
    expect(formatJson({ a: [1] })).toBe('{\n  "a": [\n    1\n  ]\n}\n');
  });
});

describe("compareText", () => {
  it("orders by character code, whatever the locale", () => {
    expect(["b", "a", "B", "a-b", "a.b", "ä"].sort(compareText)).toEqual([
      "B",
      "a",
      "a-b",
      "a.b",
      "b",
      "ä",
    ]);
  });
});
