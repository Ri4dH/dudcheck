import { join } from "node:path";
import { formatProblem, validateData } from "./lib/validate-data.js";
import { runScript } from "./lib/run-script.js";
import { importPromptCompresor } from "./prompt-compresor/import.js";
import { PLUGIN_FACTS } from "./prompt-compresor/plugin-facts.js";

await runScript(async () => {
  const dataDir = join(process.cwd(), "data");
  const { plugins, evidence } = await importPromptCompresor({ dataDir, facts: PLUGIN_FACTS });
  const { problems } = validateData(dataDir);
  if (problems.length > 0) throw new Error(problems.map(formatProblem).join("\n"));
  console.log(
    `Imported prompt-compresor-benchmark: ${String(plugins.length)} plugins, ` +
      `${String(evidence.length)} pieces of evidence.`,
  );
});
