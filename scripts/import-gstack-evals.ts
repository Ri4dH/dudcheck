import { join } from "node:path";
import { importGstackEvals } from "./gstack-evals/import.js";
import { PACK_FACTS } from "./gstack-evals/pack-facts.js";
import { runScript } from "./lib/run-script.js";
import { formatProblem, validateData } from "./lib/validate-data.js";

await runScript(async () => {
  const dataDir = join(process.cwd(), "data");
  const { plugins, evidence } = await importGstackEvals({ dataDir, facts: PACK_FACTS });
  const { problems } = validateData(dataDir);
  if (problems.length > 0) throw new Error(problems.map(formatProblem).join("\n"));
  console.log(
    `Imported gstack-evals: ${String(plugins.length)} plugins, ` +
      `${String(evidence.length)} pieces of evidence.`,
  );
});
