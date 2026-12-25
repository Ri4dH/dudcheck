#!/usr/bin/env node
import { homedir } from "node:os";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { createDownload } from "../evidence/download.js";
import { managedSettingsDir, unreadableManagedFiles } from "../settings/settings-files.js";
import { run } from "./run.js";
import { handleClosedPipe } from "./terminal.js";

handleClosedPipe(process.stdout);
handleClosedPipe(process.stderr);

const homeDir = homedir();
process.exitCode = await run(process.argv.slice(2), {
  env: process.env,
  homeDir,
  cwd: process.cwd(),
  platform: process.platform,
  managedDir: managedSettingsDir(process.platform),
  unreadableManaged: unreadableManagedFiles(process.platform, basename(homeDir)),
  bundledFile: fileURLToPath(new URL("../../index.json", import.meta.url)),
  isTerminal: process.stdout.isTTY,
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
  download: createDownload(),
  now: Date.now,
});
