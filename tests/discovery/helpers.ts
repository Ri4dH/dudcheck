import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { onTestFinished } from "vitest";
import { createDiscoveryContext } from "../../src/discovery/discover.js";
import type { DiscoveryContext } from "../../src/discovery/types.js";

export const isWindows = process.platform === "win32";

/** A made-up home folder, removed after the test. */
export interface FakeHome {
  dir: string;
  ctx: DiscoveryContext;
  /** Writes a file, given its path inside the home folder. Objects become JSON. Returns the path */
  write(file: string, content: string | object): string;
  path(...parts: string[]): string;
}

export function fakeHome(env: Record<string, string> = {}): FakeHome {
  const dir = realpathSync.native(mkdtempSync(path.join(tmpdir(), "dudcheck-test-")));
  onTestFinished(() => {
    rmSync(dir, { recursive: true, force: true });
  });
  const inside = (...parts: string[]) => path.join(dir, ...parts);
  mkdirSync(inside("project"));
  return {
    dir,
    ctx: createDiscoveryContext({ env, homeDir: dir, cwd: inside("project") }),
    path: inside,
    write(file, content) {
      const target = inside(file);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(target, typeof content === "string" ? content : JSON.stringify(content));
      return target;
    },
  };
}

/** Works on Windows without special rights, because it makes a junction there. */
export function linkFolder(target: string, link: string): void {
  mkdirSync(path.dirname(link), { recursive: true });
  symlinkSync(target, link, "junction");
}

/**
 * Links to files need special rights on Windows. Tests that use them are reported as skipped
 * there if the rights are missing. On other systems a failure is an error.
 */
export const canLinkFiles: boolean = (() => {
  if (!isWindows) return true;
  const dir = mkdtempSync(path.join(tmpdir(), "dudcheck-link-"));
  try {
    writeFileSync(path.join(dir, "file"), "");
    symlinkSync(path.join(dir, "file"), path.join(dir, "link"), "file");
    return true;
  } catch {
    return false;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
})();

export const skillFile = (name: string) => `---\nname: ${name}\ndescription: Made up.\n---\nHi.\n`;
