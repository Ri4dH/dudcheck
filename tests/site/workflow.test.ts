import { describe, expect, it } from "vitest";
import { readRepo } from "./helpers.js";

const workflow = readRepo(".github/workflows/pages.yml");
const [head = "", jobs = ""] = workflow.split("\njobs:\n");
const [build = "", deploy = ""] = jobs.split("\n  deploy:\n");

describe("the Pages workflow", () => {
  it("runs only from main", () => {
    expect(/\non:\n([^]*?)\n\n/.exec(head)?.[1]).toBe(
      "  push:\n    branches: [main]\n  workflow_dispatch:",
    );
    for (const job of [build, deploy]) {
      expect(job).toContain("\n    if: github.ref == 'refs/heads/main'\n");
    }
  });

  it("can write only in the deploy job, which runs none of our code", () => {
    expect(head).toMatch(/\npermissions:\n {2}contents: read\n\n/);
    expect(build).not.toMatch(/permissions:|: write/);
    expect(deploy.match(/\S+: write/g)).toEqual(["pages: write", "id-token: write"]);
    expect(deploy).not.toMatch(/run: |checkout/);
  });

  it("uses official actions, the full history, and checks before it builds", () => {
    const actions = [...workflow.matchAll(/uses: (\S+)/g)].map(([, action = ""]) => action);
    expect(actions.length).toBeGreaterThan(0);
    for (const action of actions) expect(action).toMatch(/^actions\/[a-z-]+@v\d+$/);
    expect(build).toContain("fetch-depth: 0");
    const commands = [...build.matchAll(/- run: (.+)/g)].map(([, command]) => command);
    expect(commands).toEqual(["npm ci", "npm run check", "npm run build-site"]);
  });
});
