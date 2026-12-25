import { execFileSync } from "node:child_process";
import { chmodSync, mkdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { listFolder, readJson, readRegularFile, resolveInside } from "../../src/discovery/files.js";
import { fakeHome, isWindows, linkFolder } from "./helpers.js";

describe("readRegularFile", () => {
  it("reads up to and including the limit", async () => {
    const home = fakeHome();
    const file = home.write("file", "12345");
    expect(await readRegularFile(file, 5)).toEqual({ status: "ok", value: Buffer.from("12345") });
    expect(await readRegularFile(file, 4)).toMatchObject({ status: "bad" });
    expect(await readRegularFile(home.write("empty", ""), 5)).toMatchObject({ status: "ok" });
  });

  it("tells a missing file from an unreadable one", async () => {
    const home = fakeHome();
    home.write("file", "");
    expect(await readRegularFile(home.path("nothing"), 5)).toEqual({ status: "missing" });
    expect(await readRegularFile(home.path("file", "inside"), 5)).toEqual({ status: "missing" });
    expect(await readRegularFile(home.dir, 5)).toMatchObject({ status: "bad" });
  });

  it.skipIf(isWindows)("doesn't wait on a pipe or read a device", async () => {
    const home = fakeHome();
    execFileSync("mkfifo", [home.path("pipe")]);
    const problem = expect.stringContaining("regular file") as string;
    expect(await readRegularFile(home.path("pipe"), 5)).toEqual({ status: "bad", problem });
    expect(await readRegularFile("/dev/zero", 5)).toEqual({ status: "bad", problem });
  });

  // Windows has no such permissions, and root ignores them.
  it.skipIf(isWindows || process.getuid?.() === 0)("reports missing permission", async () => {
    const home = fakeHome();
    chmodSync(home.write("file", "x"), 0);
    const problem = expect.stringContaining("permission denied") as string;
    expect(await readRegularFile(home.path("file"), 5)).toEqual({ status: "bad", problem });
  });
});

describe("readJson", () => {
  it("accepts a byte order mark, and brackets inside text", async () => {
    const home = fakeHome();
    const value = { a: "[".repeat(500) + '\\"' };
    const file = home.write("a.json", `\ufeff${JSON.stringify(value)}`);
    expect(await readJson(file)).toEqual({ status: "ok", value });
  });

  it.each([
    ["empty", ""],
    ["cut off", '{"a":'],
    ["not JSON", "hello"],
    ["nested too deeply", "[".repeat(100_000) + "]".repeat(100_000)],
    ["too large", JSON.stringify("x".repeat(5 * 1024 * 1024))],
  ])("rejects a file that is %s", async (_name, content) => {
    const file = fakeHome().write("a.json", content);
    expect(await readJson(file)).toMatchObject({ status: "bad" });
  });
});

describe("listFolder", () => {
  // Creating 2001 folders can take over 5 seconds on Windows.
  it("sorts by name and stops at the limit", { timeout: 60_000 }, async () => {
    const home = fakeHome();
    for (let index = 0; index < 2001; index += 1) {
      mkdirSync(home.path("many", String(index)), { recursive: true });
    }
    const many = await listFolder(home.path("many"));
    expect(many).toMatchObject({ status: "ok", value: { truncated: true } });

    for (const name of ["b", "a", "B"]) home.write(`few/${name}1/x`, "");
    const few = await listFolder(home.path("few"));
    const names = few.status === "ok" ? few.value.entries.map(({ name }) => name) : [];
    // "b1" and "B1" are one folder where case doesn't matter.
    expect(names).toEqual([...names].sort());
    expect(await listFolder(home.path("none"))).toEqual({ status: "missing" });
  });
});

describe("resolveInside", () => {
  it("follows links only while they stay inside", async () => {
    const home = fakeHome();
    home.write("base/real/file", "");
    home.write("secret/file", "");
    linkFolder(home.path("base", "real"), home.path("base", "in"));
    linkFolder(home.path("secret"), home.path("base", "out"));
    linkFolder(home.path("base", "loop"), home.path("base", "loop"));
    const check = (...parts: string[]) => resolveInside(home.path("base"), home.path(...parts));

    expect(await check("base", "in", "file")).toEqual({
      status: "ok",
      value: home.path("base", "real", "file"),
    });
    expect(await check("base", "out", "file")).toEqual({ status: "outside" });
    expect(await check("secret", "file")).toEqual({ status: "outside" });
    expect(await check("base", "none")).toEqual({ status: "missing" });
    expect((await check("base", "loop")).status).not.toBe("ok");
  });

  it("accepts the folder's real path when the folder is itself a link", async () => {
    const home = fakeHome();
    const file = home.write("real/file", "");
    linkFolder(home.path("real"), home.path("link"));
    expect(await resolveInside(home.path("link"), file)).toEqual({ status: "ok", value: file });
    expect(await resolveInside(home.path("link"), home.path("link", "file"))).toEqual({
      status: "ok",
      value: file,
    });
  });

  it("rejects a path that is outside as written, without looking at it", async () => {
    const home = fakeHome();
    for (const target of ["\\\\server\\share", "C:\\Users\\example\\x", "/nowhere", "relative"]) {
      expect(await resolveInside(home.dir, target)).toEqual({ status: "outside" });
    }
  });
});
