import { join } from "node:path";
import { formatProblem, validateData } from "./lib/validate-data.js";
import { runScript } from "./lib/run-script.js";
import { CAVEMAN } from "./tokentrial/facts.js";
import { importTokentrial } from "./tokentrial/import.js";

await runScript(async () => {
  const dataDir = join(process.cwd(), "data");
  const { plugins, evidence } = await importTokentrial({ dataDir, facts: CAVEMAN });
  const { problems } = validateData(dataDir);
  if (problems.length > 0) throw new Error(problems.map(formatProblem).join("\n"));
  console.log(
    `Imported tokentrial: ${String(plugins.length)} plugin, ` +
      `${String(evidence.length)} piece of evidence.`,
  );
});
