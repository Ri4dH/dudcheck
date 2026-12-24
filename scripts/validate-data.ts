import { existsSync } from "node:fs";

// Milestone 3 replaces this. Until then it only passes while there is no data to check.
if (existsSync("data/plugins") || existsSync("data/evidence")) {
  console.error("validate-data isn't built yet (milestone 3), but there is data to check.");
  process.exitCode = 1;
} else {
  console.log("No data files to check yet.");
}
