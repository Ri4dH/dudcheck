import {
  judgeEvidence,
  mixedDirection,
  type EvidenceVerdict,
  type VerdictInput,
} from "./verdict.js";

export type Verdict = EvidenceVerdict | "CONFLICTING";

/** How close the evidence is to the user's model. */
export type ModelMatch = "exact" | "family" | "other";

/** The verdict for one plugin on one model. */
export interface ModelJudgement<E extends VerdictInput> {
  /** The exact model tested. `null` only for `UNTESTED`. */
  model: string | null;
  /** `null` when there is no evidence, or the user's model isn't known. */
  modelMatch: ModelMatch | null;
  verdict: Verdict;
  /** What limits who the verdict applies to. Always show these next to the verdict. */
  conditions: string[];
  /** The evidence behind the verdict. For `CONFLICTING`, the results that disagree. */
  deciding: E[];
}

/** "claude-opus-5-5" -> "opus". `null` if the id has no recognisable family. */
export function modelFamily(model: string): string | null {
  return model.split("-").find((part) => part !== "claude" && /^[a-z]+$/.test(part)) ?? null;
}

function matchModel(model: string, userModel: string): ModelMatch {
  if (model === userModel) return "exact";
  const family = modelFamily(userModel);
  return family !== null && modelFamily(model) === family ? "family" : "other";
}

function judgeModel<E extends VerdictInput>(
  evidence: readonly E[],
): Pick<ModelJudgement<E>, "verdict" | "conditions" | "deciding"> {
  const judged = evidence.map((item) => ({
    item,
    verdict: judgeEvidence(item).verdict,
    direction: mixedDirection(item),
  }));
  const clear = judged.filter(({ verdict }) => verdict !== "UNCLEAR");
  const [first, ...rest] = clear;
  if (first === undefined) {
    return { verdict: "UNCLEAR", conditions: conditionsOf(evidence), deciding: [...evidence] };
  }

  // Two MIXED results can say the opposite of each other.
  const agree = rest.every(
    ({ verdict, direction }) => verdict === first.verdict && direction === first.direction,
  );
  const deciding = clear.map(({ item }) => item);
  return {
    verdict: agree ? first.verdict : "CONFLICTING",
    conditions: conditionsOf(deciding),
    deciding,
  };
}

function conditionsOf(evidence: readonly VerdictInput[]): string[] {
  return [...new Set(evidence.flatMap(({ condition }) => condition ?? []))].sort();
}

const MATCH_ORDER: readonly (ModelMatch | null)[] = ["exact", "family", "other", null];

/**
 * Judges one plugin, following "Several pieces of evidence" in methodology.md. Studies are never
 * averaged, and different models are never combined into one verdict.
 *
 * Returns one entry for the user's exact model if it has evidence. Otherwise, or without
 * `userModel`, returns one per model tested: same family first, then by model id. Never empty: a
 * plugin without evidence gives one `UNTESTED` entry.
 */
export function judgePlugin<E extends VerdictInput>(
  evidence: readonly E[],
  userModel?: string,
): ModelJudgement<E>[] {
  const usable = evidence.filter((item) => item.comparator === "none");
  if (usable.length === 0) {
    return [{ model: null, modelMatch: null, verdict: "UNTESTED", conditions: [], deciding: [] }];
  }

  const judgements = [...new Set(usable.map((item) => item.setup.model))].sort().map((model) => ({
    model,
    modelMatch: userModel === undefined ? null : matchModel(model, userModel),
    ...judgeModel(usable.filter((item) => item.setup.model === model)),
  }));

  const exact = judgements.filter(({ modelMatch }) => modelMatch === "exact");
  if (exact.length > 0) return exact;
  return judgements.sort(
    (a, b) => MATCH_ORDER.indexOf(a.modelMatch) - MATCH_ORDER.indexOf(b.modelMatch),
  );
}
