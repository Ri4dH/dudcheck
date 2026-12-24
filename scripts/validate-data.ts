import { join } from "node:path";
import { runScript } from "./lib/run-script.js";
import { formatProblem, validateData } from "./lib/validate-data.js";

await runScript(() => {
  const { problems, plugins, evidence } = validateData(join(process.cwd(), "data"));
  if (problems.length > 0) {
    throw new Error(
      [...problems.map(formatProblem), `Problems found: ${String(problems.length)}.`].join("\n"),
    );
  }
  console.log(
    `data/ is valid: ${String(plugins.length)} plugins, ${String(evidence.length)} pieces of evidence.`,
  );
});
