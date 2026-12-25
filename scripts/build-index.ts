import { writeIndex } from "./lib/build-index.js";
import { runScript } from "./lib/run-script.js";

await runScript(() => {
  const { plugins, evidence, dataCommit } = writeIndex(process.cwd());
  console.log(
    `Wrote index.json: ${String(plugins.length)} plugins, ${String(evidence.length)} pieces of ` +
      `evidence, data commit ${dataCommit}.`,
  );
});
