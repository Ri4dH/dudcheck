import { join } from "node:path";
import { formatProblem, validateData } from "./lib/validate-data.js";
import { runScript } from "./lib/run-script.js";
import { importTokenBench } from "./tokenbench/import.js";
import { TOOL_FACTS } from "./tokenbench/tool-facts.js";

await runScript(async () => {
  const dataDir = join(process.cwd(), "data");
  const { plugins, evidence } = await importTokenBench({ dataDir, facts: TOOL_FACTS });
  const { problems } = validateData(dataDir);
  if (problems.length > 0) throw new Error(problems.map(formatProblem).join("\n"));
  console.log(
    `Imported TokenBench: ${String(plugins.length)} plugins, ` +
      `${String(evidence.length)} pieces of evidence.`,
  );
});
