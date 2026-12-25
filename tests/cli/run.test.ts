import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fakeHome } from "../discovery/helpers.js";
import { runCli } from "./helpers.js";

const { version } = JSON.parse(
  readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
) as { version: string };

describe("run", () => {
  it.each(["--version", "-v"])("%s prints the version, without a request", async (flag) => {
    const result = await runCli(fakeHome(), [flag]);
    expect(result).toMatchObject({ code: 0, stdout: `dudcheck ${version}\n`, stderr: "" });
    expect(result.requests).toEqual([]);
  });

  it.each(["--help", "-h"])("%s lists the commands, without a request", async (flag) => {
    const { code, stdout, requests } = await runCli(fakeHome(), [flag]);
    expect(code).toBe(0);
    expect(stdout).toContain("dudcheck show <plugin>");
    expect(requests).toEqual([]);
  });

  it.each([
    [["--nope"]],
    [["--\u001b[31mred"]],
    [["nope"]],
    [["trial", "caveman"]],
    [["scan", "extra"]],
    [["show"]],
    [["show", "a", "b"]],
    [["show", "caveman", "--share"]],
    [["show", "caveman", "--all"]],
    [["show", "caveman", "--model", "opus"]],
    [["--model", "gpt-5"]],
    [["--path", "missing-folder"]],
  ])("%j is bad input: exit 2, nothing on stdout, no request", async (args) => {
    const result = await runCli(fakeHome(), args);
    expect(result).toMatchObject({ code: 2, stdout: "", requests: [] });
    expect(result.stderr).toMatch(/^dudcheck: /);
    expect(result.stderr).not.toContain("\u001b");
  });

  it.each([[["--offline"]], [["show", "caveman", "--offline"]]])(
    "%j without any index: exit 3, and says what to do",
    async (args) => {
      const result = await runCli(fakeHome(), args);
      expect(result).toMatchObject({ code: 3, stdout: "", requests: [] });
      expect(result.stderr).toContain("without --offline");
    },
  );

  it("exits 3 when the download fails and there is no other copy", async () => {
    const result = await runCli(fakeHome(), [], { index: null });
    expect(result).toMatchObject({ code: 3, stdout: "" });
    expect(result.stderr).toContain("connection");
  });
});
