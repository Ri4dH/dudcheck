import { join } from "node:path";
import { importJetbrains } from "./jetbrains/import.js";
import { runScript } from "./lib/run-script.js";
import { formatProblem, validateData } from "./lib/validate-data.js";

await runScript(() => {
  const dataDir = join(process.cwd(), "data");
  const { plugins, evidence } = importJetbrains(dataDir);
  const { problems } = validateData(dataDir);
  if (problems.length > 0) throw new Error(problems.map(formatProblem).join("\n"));
  console.log(
    `Imported JetBrains: ${String(plugins.length)} plugin entry, ` +
      `${String(evidence.length)} piece of evidence.`,
  );
});
