import { describe, expect, it } from "vitest";
import { createBadge, embedCode } from "../../scripts/site/badge.js";
import { collectFacts } from "../../scripts/site/facts.js";
import { modelName } from "../../src/settings/model.js";
import { realIndex } from "../cli/helpers.js";
import { factsOf, indexWith, packed, SCENARIOS, textOf, unescape } from "./helpers.js";

/** The text on the image itself, without the title. */
const visible = (svg: string) => packed(textOf(svg.replace(/<title[^]*<\/title>/, "")));
const titleOf = (svg: string) => unescape(/<title id="title">([^<]*)</.exec(svg)?.[1] ?? "");

const ALL = [
  ...collectFacts(realIndex()),
  ...Object.values(SCENARIOS).map(({ changes }) => factsOf(indexWith({}, changes))),
];

describe("createBadge", () => {
  it("shows each verdict with its model, conditions and caveats, on the image and in its title", () => {
    for (const facts of ALL) {
      const svg = createBadge(facts);
      for (const { verdict, model, summary, conditions, caveats } of facts.verdicts) {
        const named = model === null ? verdict : `${verdict} (${modelName(model)})`;
        for (const text of [named, summary.replace(/\.$/, ""), ...conditions, ...caveats]) {
          expect(visible(svg)).toContain(packed(text));
          expect(titleOf(svg)).toContain(text);
        }
      }
      expect(visible(svg)).toContain("Unofficial,notanendorsement.");
    }
  });

  it.each(Object.entries(SCENARIOS))("gives the right verdict: %s", (_name, { verdict, changes }) => {
    expect(visible(createBadge(factsOf(indexWith({}, changes))))).toContain(packed(verdict));
  });

  it.each(["W".repeat(100), "word ".repeat(20).trim(), "漢".repeat(100), "👍🏽".repeat(25)])(
    "never cuts a long condition: %s",
    (condition) => {
      const svg = createBadge(factsOf(indexWith({}, [{ condition }])));
      expect(visible(svg)).toContain(packed(condition));
      expect(titleOf(svg)).toContain(condition);
    },
  );

  it("is tall enough for all of its lines", () => {
    for (const facts of ALL) {
      const svg = createBadge(facts);
      const height = Number(/ height="(\d+)"/.exec(svg)?.[1]);
      const last = Math.max(...[...svg.matchAll(/ y="(\d+)"/g)].map(([, y]) => Number(y)));
      expect(last + 5).toBeLessThan(height);
    }
  });

  it("says that the author replied", () => {
    const authorReply = { text: "No.", url: "https://example.com/", date: "2030-01-01" };
    expect(visible(createBadge(factsOf(indexWith({ authorReply }, [{}]))))).toContain(
      "theauthorreplied:seethelinkedpage",
    );
  });

  it("looks the same whatever the verdict, and loads nothing", () => {
    for (const facts of ALL) {
      const svg = createBadge(facts);
      const colours = new Set(svg.match(/#[0-9a-f]{6}/g));
      expect([...colours].sort()).toEqual(["#1f2328", "#57606a", "#ffffff"]);
      expect(svg).not.toMatch(/href|<style|<image|url\(/);
    }
  });
});

describe("embedCode", () => {
  it("links the badge to the plugin's page, without a verdict that could go out of date", () => {
    expect(embedCode(factsOf(indexWith({ name: "a_[b]" }, [{}])))).toBe(
      "[![Test evidence for a\\_\\[b\\], collected by dudcheck]" +
        "(https://ri4dh.github.io/dudcheck/badges/dietrichgebert--ponytail.svg)]" +
        "(https://ri4dh.github.io/dudcheck/plugins/dietrichgebert--ponytail.html)",
    );
  });
});
