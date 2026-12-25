import { describe, expect, it } from "vitest";
import { fakeHome } from "../discovery/helpers.js";
import { evidenceOf, realIndex, runCli } from "./helpers.js";

const show = (plugin: string, index = realIndex(), ...flags: string[]) =>
  runCli(fakeHome(), ["show", plugin, ...flags], { index });

describe("show", () => {
  it.each(["caveman", "juliusbrussee--caveman", "JuliusBrussee/caveman", "Caveman"])(
    "finds %s",
    async (name) => {
      const { code, stdout } = await show(name);
      expect(code).toBe(0);
      expect(stdout).toContain("juliusbrussee/caveman");
    },
  );

  it("gives every detail of each comparison, and keeps the placebo apart", async () => {
    const index = realIndex();
    const { stdout } = await show("i-have-adhd", index);
    const item = evidenceOf(index, "ayghri--i-have-adhd");
    for (const text of [
      "UNCLEAR",
      "Compared with no plugin",
      "Compared with a placebo",
      "Claude Opus 5.5",
      item.subject.commit,
      "15 tasks, 30 runs with the plugin and 30 without",
      "+2.4% [-8.7%, +15.1%]",
      "0.0 points [-10.0, +10.0]",
      "2026-09-30",
      "https://github.com/simonether/skill-placebo",
      ...item.notes,
    ]) {
      expect(stdout).toContain(text);
    }
    // Next to the verdict, and in both comparisons.
    expect(stdout.split("always-on mode only")).toHaveLength(4);
    expect(stdout.match(/UNCLEAR/g)).toHaveLength(2);
  });

  it("shows evidence for something else in the repo, and says so", async () => {
    const { stdout } = await show("andrej-karpathy-skills");
    expect(stdout).toContain("UNTESTED");
    expect(stdout).toContain("The study tested the repo's CLAUDE.md, not the plugin.");
    expect(stdout).toContain("+10.5%");
    expect(stdout).toContain("not about the plugin");
    expect(stdout).not.toContain("might be");
  });

  it("shows the author's reply, and intervals or measures that are missing", async () => {
    const index = realIndex();
    const entry = index.plugins.find(({ id }) => id === "juliusbrussee--caveman");
    if (entry) entry.authorReply = { text: "Made up.", url: "https://example.com/", date: "2027-01-01" };
    const item = evidenceOf(index, "juliusbrussee--caveman");
    item.pass = null;
    item.cost = { ratio: 1.14, ci95: null };
    const { stdout } = await show("caveman", index);
    expect(stdout).toContain("Made up.");
    expect(stdout).toContain("+14.0% (no interval published)");
    expect(stdout).toContain("not measured");
  });

  it("prefers the plugin when a repo has another entry too, and names the other", async () => {
    const index = realIndex();
    const plugin = index.plugins.find(({ id }) => id === "dietrichgebert--ponytail");
    if (plugin === undefined) throw new Error("no ponytail");
    const other = "dietrichgebert--ponytail--made-up";
    index.plugins.push({ ...plugin, id: other, name: "made-up part", pluginNames: [] });

    const { code, stdout } = await show("DietrichGebert/ponytail", index);
    expect(code).toBe(0);
    expect(stdout).toContain("Compared with no plugin");
    expect(stdout).toContain(`Also from this repo: dudcheck show ${other}`);
    const reverse = await show(other, index);
    expect(reverse.stdout).toContain("Also from this repo: dudcheck show dietrichgebert--ponytail\n");
    expect((await show("caveman", index)).stdout).not.toContain("Also from");
  });

  it("lists the choices for an ambiguous name, and exits 2", async () => {
    const index = realIndex();
    const [first] = index.plugins.filter(({ name }) => name === "caveman");
    if (first) {
      index.plugins.push({ ...first, id: "made-up--caveman", repo: "made-up/caveman" });
    }
    const { code, stdout, stderr } = await show("caveman", index);
    expect({ code, stdout }).toEqual({ code: 2, stdout: "" });
    expect(stderr).toContain("juliusbrussee--caveman");
    expect(stderr).toContain("made-up--caveman");
  });

  it("exits 2 for a plugin that isn't in the database", async () => {
    const { code, stdout, stderr } = await show("nothing\u001b[31m");
    expect({ code, stdout }).toEqual({ code: 2, stdout: "" });
    expect(stderr).toContain("No evidence");
    expect(stderr).not.toContain("\u001b");
  });

  it("--json has the same facts", async () => {
    const { stdout } = await show("andrej-karpathy-skills", realIndex(), "--json");
    expect(JSON.parse(stdout)).toMatchObject({
      schemaVersion: 1,
      plugin: { id: "multica-ai--andrej-karpathy-skills" },
      aboutPlugin: false,
      reason: "The study tested the repo's CLAUDE.md, not the plugin.",
      verdicts: [{ verdict: "UNTESTED" }],
      evidence: [{ comparator: "none" }, { comparator: "placebo" }],
    });
    const adhd = await show("i-have-adhd", realIndex(), "--json");
    expect(JSON.parse(adhd.stdout)).toMatchObject({
      aboutPlugin: true,
      verdicts: [{ verdict: "UNCLEAR", conditions: ["always-on mode only"] }],
    });
  });
});
