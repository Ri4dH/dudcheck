import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { buildIndex, writeIndex } from "../../scripts/lib/build-index.js";
import { formatJson } from "../../scripts/lib/json-file.js";
import { indexSchema } from "../../src/evidence/schemas.js";
import { evidenceExample, pluginExample } from "../fixtures/examples.js";
import { EVIDENCE_FILE, PLUGIN_FILE, put, putValidData } from "./fixtures/data-dir.js";
import { newRepo, openRepo } from "./fixtures/git-repo.js";
import { tempDir } from "./fixtures/temp-dir.js";

function repoWithData() {
  const repo = newRepo();
  putValidData(repo.dataDir);
  const dataCommit = repo.commitAll("2030-01-02T01:30:00+05:00");
  return { ...repo, dataCommit };
}

describe("buildIndex", () => {
  it("holds the data, the last commit that changed it and that commit's date in UTC", () => {
    const { root, dataCommit, commitAll } = repoWithData();
    writeFileSync(join(root, "code.ts"), "unrelated\n");
    expect(commitAll("2030-06-01T00:00:00Z")).not.toBe(dataCommit);

    const index = buildIndex(root);
    expect(index).toEqual({
      schemaVersion: 1,
      generatedAt: "2030-01-01T20:30:00Z",
      dataCommit,
      plugins: [pluginExample()],
      evidence: [evidenceExample()],
    });
    expect(indexSchema.parse(index)).toEqual(index);
  });

  it("sorts by id, study, model and comparator, whatever the order in the files", () => {
    const { root, dataDir, commitAll } = repoWithData();
    for (const id of ["b--b", "a--z", "a--b-c", "a--b.c", "a--b"]) {
      put(dataDir, `plugins/${id}.json`, {
        ...pluginExample(),
        id,
        repo: id.replace("--", "/"),
      });
    }
    put(dataDir, EVIDENCE_FILE.replace("none", "placebo"), {
      ...evidenceExample(),
      comparator: "placebo",
    });
    put(dataDir, EVIDENCE_FILE.replace("opus-5-5", "haiku-5-5"), {
      ...evidenceExample(),
      setup: { ...evidenceExample().setup, model: "claude-haiku-5-5" },
    });
    commitAll("2030-01-03T00:00:00Z");

    const index = buildIndex(root);
    expect(index.plugins.map(({ id }) => id)).toEqual([
      "a--b",
      "a--b-c",
      "a--b.c",
      "a--z",
      "b--b",
      "dietrichgebert--ponytail",
    ]);
    expect(index.evidence.map(({ setup, comparator }) => [setup.model, comparator])).toEqual([
      ["claude-haiku-5-5", "none"],
      ["claude-opus-5-5", "none"],
      ["claude-opus-5-5", "placebo"],
    ]);
  });

  it("gives the same bytes in another clone", () => {
    const { root } = repoWithData();
    const clone = join(tempDir(), "clone");
    openRepo(root).git("clone", "--quiet", "--config", "core.autocrlf=false", root, clone);

    writeIndex(root);
    writeIndex(clone);
    const bytes = readFileSync(join(root, "index.json"));
    expect(readFileSync(join(clone, "index.json")).equals(bytes)).toBe(true);
    writeIndex(root);
    expect(readFileSync(join(root, "index.json")).equals(bytes)).toBe(true);
  });
});

describe("buildIndex refuses", () => {
  it.each<[string, (dataDir: string) => void]>([
    ["changed", (dir) => { put(dir, PLUGIN_FILE, { ...pluginExample(), name: "new" }); }],
    ["deleted", (dir) => { rmSync(join(dir, "LICENSE")); }],
    ["untracked", (dir) => {
      put(dir, "plugins/a--b.json", { ...pluginExample(), id: "a--b", repo: "a/b" });
    }],
  ])("a %s file in data/", (_name, change) => {
    const { root, dataDir } = repoWithData();
    change(dataDir);
    expect(() => buildIndex(root)).toThrow(/data\/ has changes that aren't committed/);
  });

  it("a change that is staged but not committed", () => {
    const { root, dataDir, git } = repoWithData();
    put(dataDir, PLUGIN_FILE, { ...pluginExample(), name: "new" });
    git("add", "data");
    expect(() => buildIndex(root)).toThrow(/aren't committed.*dietrichgebert--ponytail/s);
  });

  it("a data file that git ignores", () => {
    const { root, dataDir } = repoWithData();
    writeFileSync(join(root, ".git", "info", "exclude"), "a--b.json\n");
    put(dataDir, "plugins/a--b.json", { ...pluginExample(), id: "a--b", repo: "a/b" });
    expect(() => buildIndex(root)).toThrow(/aren't committed.*a--b\.json/s);
  });

  it("data that was never committed", () => {
    const { root, dataDir } = newRepo();
    putValidData(dataDir);
    expect(() => buildIndex(root)).toThrow(/no commit with data\/ in it/);
  });

  it("data that was never committed, in a repo with other commits", () => {
    const { root, dataDir, commitAll } = newRepo();
    writeFileSync(join(root, "code.ts"), "unrelated\n");
    commitAll("2030-01-01T00:00:00Z");
    putValidData(dataDir);
    expect(() => buildIndex(root)).toThrow(/no commit with data\/ in it/);
  });

  it("a folder that isn't a git repository", () => {
    const root = tempDir();
    putValidData(join(root, "data"));
    expect(() => buildIndex(root)).toThrow(/git/);
  });

  it("invalid data, listing every problem", () => {
    const { root, dataDir, commitAll } = repoWithData();
    put(dataDir, "stray.txt", "x");
    put(dataDir, PLUGIN_FILE, "{");
    commitAll("2030-01-03T00:00:00Z");
    expect(() => buildIndex(root)).toThrow(
      /data\/plugins\/.*isn't valid JSON[^]*data\/stray\.txt: unexpected file/,
    );
  });

  it("a shallow clone that is missing the commit, and accepts one that has it", () => {
    const { root, dataDir, dataCommit, commitAll } = repoWithData();
    writeFileSync(join(root, "code.ts"), "unrelated\n");
    commitAll("2030-01-03T00:00:00Z");
    const shallow = join(tempDir(), "shallow");
    const cloneShallow = () => {
      rmSync(shallow, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
      openRepo(root).git(
        ...["clone", "--quiet", "--config", "core.autocrlf=false", "--depth", "2"],
        ...[pathToFileURL(root).href, shallow],
      );
    };

    // The whole history is two commits, so nothing is cut off.
    cloneShallow();
    expect(buildIndex(shallow).dataCommit).toBe(dataCommit);

    // Now the data commit is third, and git would blame the oldest commit it has.
    writeFileSync(join(root, "code.ts"), "unrelated, again\n");
    commitAll("2030-01-04T00:00:00Z");
    cloneShallow();
    expect(() => buildIndex(shallow)).toThrow(/shallow.*fetch-depth: 0/s);

    // The newest commit changes the data, and its parent is there to compare with.
    put(dataDir, PLUGIN_FILE, { ...pluginExample(), name: "new" });
    const newest = commitAll("2030-01-05T00:00:00Z");
    cloneShallow();
    expect(buildIndex(shallow).dataCommit).toBe(newest);
  });
});

describe("writeIndex", () => {
  it("writes index.json at the repo root and doesn't touch data/", () => {
    const { root, git } = repoWithData();
    expect(writeIndex(root)).toEqual(buildIndex(root));
    expect(readFileSync(join(root, "index.json"), "utf8")).toBe(formatJson(buildIndex(root)));
    expect(git("status", "--porcelain")).toBe("?? index.json");
  });
});
