import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { expect, it, onTestFinished } from "vitest";
import { handleClosedPipe } from "../../src/cli/terminal.js";

it("stops quietly when the program reading the output closes it", async () => {
  // A small program of our own, as the real one isn't built when the tests run.
  const dir = mkdtempSync(path.join(tmpdir(), "dudcheck-pipe-"));
  onTestFinished(() => {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  });
  const script = `const handle = ${handleClosedPipe.toString()}; handle(process.stdout);
    setInterval(() => process.stdout.write("x".repeat(1e5)), 1);`;
  const child = spawn(process.execPath, ["-e", script], { cwd: dir });
  let stderr = "";
  child.stderr.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
  child.stdout.once("data", () => child.stdout.destroy());
  const code = await new Promise((resolve) => child.on("close", resolve));
  expect({ code, stderr }).toEqual({ code: 0, stderr: "" });
});
