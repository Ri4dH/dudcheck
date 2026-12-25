import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, it } from "vitest";
import { fakeHome } from "../discovery/helpers.js";
import { ADHD, CAVEMAN, install, PONYTAIL, realIndex, runCli } from "./helpers.js";

const SECRET = "made-up-secret";
const FILES = [
  ".claude/settings.json",
  "project/.claude/settings.json",
  "project/.claude/settings.local.json",
  "managed/managed-settings.json",
  "managed/managed-settings.d/10.json",
];
const settings = {
  apiKeyHelper: `echo ${SECRET}`,
  env: { ANTHROPIC_API_KEY: SECRET, ANTHROPIC_MODEL: SECRET },
  model: `arn:aws:bedrock:${SECRET}`,
  enabledPlugins: { [`${SECRET}@market`]: false, "caveman@caveman": SECRET, "ponytail@ponytail": false },
  [SECRET]: { [SECRET]: [SECRET] },
};
const CONTENTS: [string, string][] = [
  ["valid", JSON.stringify(settings)],
  ["cut off", JSON.stringify(settings).slice(0, -1)],
  // JSON.parse quotes the text around the first mistake.
  ["a bare secret", SECRET],
  ["a secret after a mistake", `{"model": ${SECRET}}`],
  ["wrong types", JSON.stringify({ ...settings, model: [SECRET], enabledPlugins: [SECRET] })],
  ["a list", JSON.stringify([settings])],
];
const COMMANDS = [[], ["--json"], ["--share"], ["--offline"], ["show", "caveman"]];

function filesIn(folder: string): string[] {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name));
}

it.each(FILES.flatMap((file) => CONTENTS.map(([kind, text]) => [file, kind, text] as const)))(
  "no secret leaves %s (%s)",
  async (file, _, text) => {
    const home = fakeHome();
    install(home, [ADHD, CAVEMAN, PONYTAIL]);
    home.write(file, text);
    const before = new Set(filesIn(home.dir));
    for (const args of COMMANDS) {
      const { code, stdout, stderr } = await runCli(home, args, { bundled: realIndex() });
      expect(code).toBe(0);
      expect(stdout + stderr).not.toContain(SECRET);
    }
    const written = filesIn(home.dir).filter((name) => !before.has(name));
    expect(written.map((name) => path.basename(name)).sort()).toEqual([
      "bundled.json",
      "dudcheck-card.svg",
      "index.json",
    ]);
    for (const name of written) expect(readFileSync(name, "utf8")).not.toContain(SECRET);
  },
);
