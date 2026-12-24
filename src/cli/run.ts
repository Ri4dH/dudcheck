import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";

export interface Output {
  stdout(text: string): void;
  stderr(text: string): void;
}

// The same relative path works from src/cli and dist/cli.
function readVersion(): string {
  const path = new URL("../../package.json", import.meta.url);
  return (JSON.parse(readFileSync(path, "utf8")) as { version: string }).version;
}

/** Runs the command and returns its exit code (see cli.md). */
export function run(args: string[], output: Output): number {
  try {
    parseArgs({ args, options: { version: { type: "boolean", short: "v" } } });
  } catch (error) {
    output.stderr(`dudcheck: ${error instanceof Error ? error.message : String(error)}\n`);
    return 2;
  }
  // There are no commands yet, so every valid call prints the version.
  output.stdout(`dudcheck ${readVersion()}\n`);
  return 0;
}
