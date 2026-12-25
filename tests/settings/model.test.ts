import { describe, expect, it } from "vitest";
import { modelName, parseModel } from "../../src/settings/model.js";

describe("parseModel", () => {
  it.each([
    ["claude-opus-5-5", { id: "claude-opus-5-5", exact: true }],
    [" Claude-Opus-5-5[1m] ", { id: "claude-opus-5-5", exact: true }],
    ["claude-haiku-4-5-20251001", { id: "claude-haiku-4-5-20251001", exact: true }],
    // What an alias stands for changes over time and by account, so only the family is known.
    ["opus", { id: "opus", exact: false }],
    ["sonnet[1m]", { id: "sonnet", exact: false }],
  ])("%s", (text, expected) => {
    expect(parseModel(text)).toEqual(expected);
  });

  it.each([
    "",
    "default",
    "best",
    "opusplan",
    "gpt-5",
    "claude-",
    "sk-ant-made-up",
    "claude-opus\u001b[31m",
    "arn:aws:bedrock:us-east-2:000000000000:application-inference-profile/made-up",
    `claude-${"a".repeat(100)}`,
  ])("%j isn't known", (text) => {
    expect(parseModel(text)).toBeUndefined();
  });
});

it.each([
  ["claude-opus-5-5", "Claude Opus 5.5"],
  ["claude-sonnet-5", "Claude Sonnet 5"],
  ["claude-haiku-4-5-20251001", "claude-haiku-4-5-20251001"],
  ["something-else", "something-else"],
])("modelName(%s)", (id, name) => {
  expect(modelName(id)).toBe(name);
});
