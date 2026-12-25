import { writeFile } from "node:fs/promises";
import path from "node:path";
import { discoverPlugins } from "../discovery/discover.js";
import { parseModel } from "../settings/model.js";
import { readSettings } from "../settings/settings.js";
import { createCard } from "./card.js";
import { EXIT, type ScanInput } from "./context.js";
import { buildReport } from "./report.js";
import { scanText } from "./scan-text.js";
import { createPaint, printNotices, toJson } from "./terminal.js";

const CARD_FILE = "dudcheck-card.svg";

export async function scan(input: ScanInput): Promise<number> {
  const { cli, flags, loaded, discovery, modelFlag } = input;
  const [found, settings] = await Promise.all([
    discoverPlugins(discovery),
    readSettings(discovery, cli),
  ]);
  const model = modelFlag === undefined ? settings.model : parseModel(modelFlag);
  const warnings = [...loaded.notices, ...settings.warnings, ...found.warnings];
  const { index, source } = loaded;
  const report = buildReport({
    plugins: found.plugins,
    index,
    source,
    settings,
    model,
    warnings,
  });

  if (flags.json) cli.stdout(toJson(report));
  else {
    printNotices(cli, warnings);
    cli.stdout(scanText(report, index, model, createPaint(cli), flags.all));
  }
  if (!flags.share) return EXIT.ok;

  const card = createCard(report, index);
  if (card === undefined) {
    cli.stderr("dudcheck: None of your plugins has evidence yet, so there is no card to share.\n");
    return EXIT.ok;
  }
  return saveCard(input, card);
}

async function saveCard({ cli, flags }: ScanInput, card: string): Promise<number> {
  try {
    // "wx" never replaces a file or follows a link.
    await writeFile(path.join(cli.cwd, CARD_FILE), card, { flag: "wx" });
  } catch (error) {
    const exists = error instanceof Error && "code" in error && error.code === "EEXIST";
    const problem = exists
      ? `${CARD_FILE} already exists here. Move or delete it, then try again.`
      : `Couldn't write ${CARD_FILE} here. Check that you can write to this folder.`;
    cli.stderr(`dudcheck: ${problem}\n`);
    return exists ? EXIT.badInput : EXIT.unexpected;
  }
  (flags.json ? cli.stderr : cli.stdout)(`\nSaved the card as ${CARD_FILE}\n`);
  return EXIT.ok;
}
