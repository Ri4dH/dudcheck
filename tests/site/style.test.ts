import { describe, expect, it } from "vitest";
import { verdictClass } from "../../scripts/site/verdicts.js";
import { readRepo, SCENARIOS } from "./helpers.js";
import type { Verdict } from "../../src/verdict/combine.js";

const css = readRepo("site/style.css");
const [light = "", dark = ""] = css.split("@media (prefers-color-scheme: dark)");
const colours = (part: string) =>
  new Map([...part.matchAll(/--([a-z-]+): (#[0-9a-f]{6});/g)].map(([, name = "", hex = ""]) => [name, hex]));

/** Relative luminance and contrast, as WCAG defines them. */
function luminance(hex: string): number {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
    const value = parseInt(hex.slice(i, i + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [low = 0, high = 0] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

describe("the stylesheet", () => {
  it.each([["light", colours(light)], ["dark", colours(dark)]])(
    "has readable text in %s mode",
    (_name, palette) => {
      expect(palette.size).toBeGreaterThan(10);
      const text = [...palette].filter(([name]) => !["background", "panel", "rule"].includes(name));
      for (const background of ["background", "panel"]) {
        for (const [name, colour] of text) {
          const ratio = contrast(colour, palette.get(background) ?? "");
          expect(ratio, `${name} on ${background}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    },
  );

  it("has a colour for every verdict in both modes", () => {
    for (const { verdict } of Object.values(SCENARIOS)) {
      const name = verdictClass(verdict as Verdict).slice(2);
      expect(css).toContain(`.v-${name} { color: var(--${name})`);
      expect(colours(light).has(name) && colours(dark).has(name)).toBe(true);
    }
  });

  it("loads nothing", () => {
    expect(css).not.toMatch(/url\(|@import|@font-face/);
  });
});
