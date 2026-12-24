import { join } from "node:path";
import { formatProblem, validateData } from "./lib/validate-data.js";
import { runScript } from "./lib/run-script.js";
import { importSkillPlacebo } from "./skill-placebo/import.js";
import { PLUGIN_FACTS } from "./skill-placebo/plugin-facts.js";

await runScript(async () => {
  const dataDir = join(process.cwd(), "data");
  const { plugins, evidence } = await importSkillPlacebo({ dataDir, facts: PLUGIN_FACTS });
  const { problems } = validateData(dataDir);
  if (problems.length > 0) throw new Error(problems.map(formatProblem).join("\n"));
  console.log(
    `Imported skill-placebo: ${String(plugins.length)} plugins, ` +
      `${String(evidence.length)} pieces of evidence.`,
  );
});
