import { expect, it } from "vitest";
import type { Evidence } from "../../src/evidence/schemas.js";
import { summarize } from "../../src/cli/wording.js";
import { judgePlugin } from "../../src/verdict/combine.js";
import { evidenceOf, realIndex } from "./helpers.js";

type Cost = Evidence["cost"];
type Pass = Evidence["pass"];
const cost = (ratio: number, ...ci: number[]): Cost => ({
  ratio,
  ci95: ci.length === 2 ? (ci as [number, number]) : null,
});
const pass = (diffPp: number, ...ci: number[]): Pass => ({
  plugin: 0.5,
  comparator: 0.5,
  diffPp,
  ciPp95: ci.length === 2 ? (ci as [number, number]) : null,
});

it.each<[string, Cost, Pass, Partial<Evidence["sample"]>, string]>([
  ["HURTS", cost(1.1, 0.9, 1.3), pass(-10, -15, -5), {}, "-10.0 points in pass rate, +10% cost"],
  ["HELPS", null, pass(10, 5, 15), {}, "+10.0 points in pass rate, cost not measured"],
  ["HELPS", cost(0.8, 0.7, 0.9), pass(0, -9, 9), {}, "-20% cost, no proven change in pass rate"],
  ["HELPS", cost(0.8, 0.7, 0.9), null, {}, "-20% cost, pass rate not measured"],
  // A drop that may be real must not read as "no change".
  ["HELPS", cost(0.8, 0.7, 0.9), pass(-3.5), {}, "-20% cost, -3.5 points in pass rate (no interval published)"],
  ["COSTS MORE", cost(1.2, 1.1, 1.3), pass(2), {}, "+20% cost, +2.0 points in pass rate (no interval published)"],
  ["MIXED", cost(1.2, 1.1, 1.3), pass(10, 5, 15), {}, "+10.0 points in pass rate, +20% cost"],
  ["DUD", cost(1.01, 0.95, 1.05), pass(0, -2, 2), {}, "any effect is small: 0.0 points in pass rate, +1% cost"],
  // Never "0% cost" next to a verdict that says it costs more.
  ["COSTS MORE", cost(1.004, 1.001, 1.008), null, {}, "+0.4% cost, pass rate not measured"],
  // "Too few runs" only when that is the reason.
  ["UNCLEAR", cost(1.1, 0.8, 1.3), pass(0, -9, 9), {}, "+10% cost, too few runs to tell"],
  ["UNCLEAR", cost(1.1, 1.05, 1.2), null, { runsPlugin: 5 }, "+10% cost, too few runs to tell"],
  ["UNCLEAR", cost(1.1, 1.05, 1.2), null, { tasks: 3 }, "+10% cost, too few tasks to tell"],
  ["UNCLEAR", cost(1.1), pass(1), {}, "+10% cost, no intervals published, so there's no telling"],
  ["UNCLEAR", cost(1, 0.99, 1.01), null, {}, "0% cost, no proven difference, pass rate not measured"],
  ["UNCLEAR", null, pass(0, -1, 1), {}, "0.0 points in pass rate, no proven difference, cost not measured"],
  ["UNCLEAR", cost(1, 0.99, 1.01), pass(1), {}, "0% cost, no proven difference, no interval for pass rate"],
])("%s: %j %j %j", (verdict, costValue, passValue, sample, summary) => {
  const item = evidenceOf(realIndex(), "juliusbrussee--caveman");
  item.cost = costValue;
  item.pass = passValue;
  item.sample = { ...item.sample, ...sample };
  const [judgement] = judgePlugin([item]);
  if (judgement === undefined) throw new Error("no judgement");
  expect([judgement.verdict, summarize(judgement).summary]).toEqual([verdict, summary]);
});
