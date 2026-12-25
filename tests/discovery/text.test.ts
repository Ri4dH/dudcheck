import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  cleanText,
  displayPath,
  isInside,
  isPlainName,
  shortList,
} from "../../src/discovery/text.js";

const { posix, win32 } = path;

describe("isInside", () => {
  it.each([
    ["/a/b", "/a/b", true],
    ["/a/b", "/a/b/c", true],
    ["/a/b", "/a/b/..c", true],
    ["/a/b", "/a/bc", false],
    ["/a/b", "/a", false],
    ["/a/b", "/a/b/../c", false],
    ["/a/b", "c", false],
    ["/a/b", "C:\\a\\b", false],
  ])("on macOS and Linux: %s, %s -> %s", (folder, target, expected) => {
    expect(isInside(folder, target, posix)).toBe(expected);
  });

  it.each([
    ["C:\\Users\\example\\.claude", "C:\\Users\\example\\.claude\\plugins", true],
    ["C:\\Users\\example\\.claude", "c:\\users\\EXAMPLE\\.claude\\plugins", true],
    ["C:\\Users\\example\\.claude", "C:/Users/example/.claude/plugins", true],
    ["C:\\Users\\example\\.claude", "C:\\Users\\example\\.claude\\..\\other", false],
    ["C:\\Users\\example\\.claude", "D:\\Users\\example\\.claude", false],
    ["C:\\Users\\example\\.claude", "\\\\server\\share", false],
  ])("on Windows: %s, %s -> %s", (folder, target, expected) => {
    expect(isInside(folder, target, win32)).toBe(expected);
  });
});

describe("displayPath", () => {
  it("shortens the home folder to ~ and uses forward slashes", () => {
    expect(displayPath("/home/example/.claude/skills", "/home/example", posix)).toBe(
      "~/.claude/skills",
    );
    expect(displayPath("C:\\Users\\example\\.claude", "C:\\Users\\example", win32)).toBe(
      "~/.claude",
    );
    expect(displayPath("/home/example", "/home/example", posix)).toBe("~");
    expect(displayPath("/srv/claude", "/home/example", posix)).toBe("/srv/claude");
  });

  it("removes control characters", () => {
    expect(displayPath("/srv/a\u001b[31mb", "/home/example", posix)).toBe("/srv/a[31mb");
  });
});

describe("text from files", () => {
  it("loses control, invisible and direction-changing characters, and is cut", () => {
    expect(cleanText("a\u001b]0;x\u0007b\u009b\r\n\u202ec\u200b")).toBe("a]0;xbc");
    expect(cleanText("x".repeat(500))).toHaveLength(103);
  });

  it("is a plain name only if nothing has to be removed", () => {
    expect(isPlainName("caf\u00e9 tools")).toBe(true);
    for (const name of ["", " ", "a\u0000", "a\u200bb", "x".repeat(101)]) {
      expect(isPlainName(name)).toBe(false);
    }
  });

  it("is listed shortly", () => {
    expect(shortList(["a", "b"])).toBe("a, b");
    expect(shortList(["a", "b", "c", "d", "e"])).toBe("a, b, c and 2 more");
  });
});
