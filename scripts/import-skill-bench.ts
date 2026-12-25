import { join } from "node:path";
import { formatProblem, validateData } from "./lib/validate-data.js";
import { runScript } from "./lib/run-script.js";
import { importSkillBench } from "./skill-bench/import.js";
import { ARM_FACTS } from "./skill-bench/arm-facts.js";

await runScript(async () => {
  const dataDir = join(process.cwd(), "data");
  const { plugins, evidence } = await importSkillBench({ dataDir, facts: ARM_FACTS });
  const { problems } = validateData(dataDir);
  if (problems.length > 0) throw new Error(problems.map(formatProblem).join("\n"));
  console.log(
    `Imported skill-bench: ${String(plugins.length)} plugins, ` +
      `${String(evidence.length)} pieces of evidence.`,
  );
});
