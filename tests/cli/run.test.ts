import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { run } from "../../src/cli/run.js";

const { version } = JSON.parse(
  readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
) as { version: string };

function capture(args: string[]) {
  let stdout = "";
  let stderr = "";
  const code = run(args, {
    stdout: (text) => (stdout += text),
    stderr: (text) => (stderr += text),
  });
  return { code, stdout, stderr };
}

describe("run", () => {
  it.each([[[]], [["--version"]], [["-v"]]])("%j prints the version", (args) => {
    expect(capture(args)).toEqual({ code: 0, stdout: `dudcheck ${version}\n`, stderr: "" });
  });

  it.each([[["--nope"]], [["scan"]]])("%j is bad input: exit 2, nothing on stdout", (args) => {
    const result = capture(args);
    expect(result).toMatchObject({ code: 2, stdout: "" });
    expect(result.stderr).toMatch(/^dudcheck: /);
  });
});
