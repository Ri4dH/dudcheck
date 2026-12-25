import { runScript } from "./lib/run-script.js";
import { buildSite } from "./site/build.js";

await runScript(() => {
  const count = buildSite(process.cwd());
  console.log(`Wrote ${String(count)} files to build/site.`);
});
