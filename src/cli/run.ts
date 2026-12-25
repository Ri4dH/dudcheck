import { readFileSync } from "node:fs";
import { stat } from "node:fs/promises";
import { parseArgs } from "node:util";
import { createDiscoveryContext } from "../discovery/discover.js";
import { cleanText, stripHidden } from "../discovery/text.js";
import { cacheFolder, createIndexStore } from "../evidence/index-store.js";
import { parseModel } from "../settings/model.js";
import { type CliContext, EXIT, ISSUES_URL } from "./context.js";
import { scan } from "./scan.js";
import { show } from "./show.js";
import { printNotices } from "./terminal.js";

const HELP = `Shows whether your Claude Code plugins have been shown to help, hurt or do nothing.

  dudcheck                  Check the plugins and skills you have installed
  dudcheck show <plugin>    Show all evidence for one plugin

  --model <id>   Show verdicts for this model, such as claude-opus-5-5
  --all          List the plugins with no evidence too
  --json         Print JSON
  --offline      Don't download anything
  --path <dir>   Project to check. Default: this folder
  --share        Save a summary card as an SVG file

  --help, --version

--all, --model, --path and --share don't work with show.
dudcheck only downloads the public evidence. It sends nothing about you or your plugins.
`;

const OPTIONS = {
  version: { type: "boolean", short: "v" },
  help: { type: "boolean", short: "h" },
  model: { type: "string" },
  all: { type: "boolean" },
  json: { type: "boolean" },
  offline: { type: "boolean" },
  path: { type: "string" },
  share: { type: "boolean" },
} as const;

const parse = (args: string[]) => parseArgs({ args, options: OPTIONS, allowPositionals: true });

/** A mistake in the arguments. */
class BadInput extends Error {}

// The same relative path works from src/cli and dist/cli.
function readVersion(): string {
  const path = new URL("../../package.json", import.meta.url);
  return (JSON.parse(readFileSync(path, "utf8")) as { version: string }).version;
}

/** Runs the command and returns its exit code (see cli.md). Never throws. */
export async function run(args: string[], cli: CliContext): Promise<number> {
  try {
    return await runCommand(args, cli);
  } catch (error) {
    if (error instanceof BadInput) {
      cli.stderr(`dudcheck: ${error.message}\n`);
      return EXIT.badInput;
    }
    // The error's own text could quote a file, so only its kind is shown.
    const kind = error instanceof Error ? cleanText(error.name) : "unknown";
    cli.stderr(`dudcheck: Unexpected error (${kind}). Update dudcheck, or report it at ${ISSUES_URL}\n`);
    return EXIT.unexpected;
  }
}

async function runCommand(args: string[], cli: CliContext): Promise<number> {
  const { values, positionals } = parseOrFail(args);
  if (values.version === true) {
    cli.stdout(`dudcheck ${readVersion()}\n`);
    return EXIT.ok;
  }
  if (values.help === true) {
    cli.stdout(HELP);
    return EXIT.ok;
  }

  const [command = "scan", wanted, ...extra] = positionals;
  if (command !== "scan" && command !== "show") {
    throw new BadInput(`There is no command "${cleanText(command)}". Try dudcheck --help.`);
  }
  if (extra.length > 0 || (command === "scan" && wanted !== undefined)) {
    throw new BadInput("Too many arguments. Try dudcheck --help.");
  }
  const { model, path: projectDir } = values;
  const flags = {
    json: values.json ?? false,
    offline: values.offline ?? false,
    share: values.share ?? false,
    all: values.all ?? false,
  };
  if (command === "show") {
    if (wanted === undefined) throw new BadInput("Name a plugin: dudcheck show <plugin>");
    if (model !== undefined || projectDir !== undefined || flags.share || flags.all) {
      throw new BadInput("--all, --model, --path and --share don't work with show.");
    }
  }
  if (model !== undefined && parseModel(model) === undefined) {
    throw new BadInput("--model needs a Claude model id, such as claude-opus-5-5.");
  }
  const { env, homeDir, cwd } = cli;
  const discovery = createDiscoveryContext({
    env,
    homeDir,
    cwd,
    ...(projectDir !== undefined && { projectDir }),
  });
  if (projectDir !== undefined && !(await isFolder(discovery.projectDir))) {
    throw new BadInput("--path needs a folder that exists.");
  }

  const store = createIndexStore({
    cacheDir: cacheFolder(cli.platform, env, homeDir),
    bundledFile: cli.bundledFile,
    download: cli.download,
    now: cli.now,
  });
  const loaded = await store.load({ offline: flags.offline });
  if (loaded === undefined) {
    const advice = flags.offline
      ? "Run dudcheck once without --offline."
      : "Check your internet connection, then try again.";
    printNotices(cli, [`There is no evidence to check against. ${advice}`]);
    return EXIT.noIndex;
  }
  if (wanted !== undefined) return show({ cli, flags, loaded }, wanted);
  return scan({ cli, flags, loaded, discovery, ...(model !== undefined && { modelFlag: model }) });
}

function parseOrFail(args: string[]): ReturnType<typeof parse> {
  try {
    return parse(args);
  } catch (error) {
    // Only quotes the arguments.
    throw new BadInput(error instanceof Error ? stripHidden(error.message) : "Bad arguments.");
  }
}

async function isFolder(target: string): Promise<boolean> {
  try {
    return (await stat(target)).isDirectory();
  } catch {
    return false;
  }
}
