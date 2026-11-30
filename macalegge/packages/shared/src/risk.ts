// Rischio di un Topic calcolato dagli esiti delle regole, mai deciso dall'AI.
// Stessi esiti => stesso badge, su web e mobile.

export type PositionKind = "starting" | "fallback" | "not_acceptable";
export type RuleOutcome = "met" | "not_met" | "detected" | "not_detected" | "not_verifiable" | "pending";
export type RiskLevel = "none" | "medium" | "high" | "not_verifiable" | "not_found" | "pending";

export interface PositionResult {
  kind: PositionKind;
  outcomes: RuleOutcome[];
}

export interface TopicEvaluation {
  positions: PositionResult[];
  /** true se in nessun documento c'è un passaggio pertinente al Topic */
  nothingFound?: boolean;
}

const judged = (o: RuleOutcome) => o !== "not_verifiable" && o !== "pending";

export function topicRisk({ positions, nothingFound }: TopicEvaluation): RiskLevel {
  const all = positions.flatMap((p) => p.outcomes);
  if (all.length === 0) return "not_verifiable";
  if (all.some((o) => o === "pending")) return "pending";
  if (nothingFound) return "not_found";

  const notAcceptable = positions.filter((p) => p.kind === "not_acceptable");
  if (notAcceptable.some((p) => p.outcomes.some((o) => o === "detected"))) return "high";

  const allMet = (p: PositionResult) => p.outcomes.length > 0 && p.outcomes.every((o) => o === "met");
  if (positions.some((p) => p.kind === "starting" && allMet(p))) return "none";
  if (positions.some((p) => p.kind === "fallback" && allMet(p))) return "medium";

  if (!all.some(judged)) return "not_verifiable";
  // una posizione di partenza o di ripiego che nessuna regola smentisce, ma con regole non verificabili,
  // potrebbe reggere: il rischio non si può stabilire (scelta dello studio, 30/11/2026)
  const couldHold = (p: PositionResult) => p.kind !== "not_acceptable" && p.outcomes.length > 0
    && p.outcomes.every((o) => o === "met" || o === "not_verifiable");
  if (positions.some(couldHold)) return "not_verifiable";
  return "high";
}

/** "2/3 soddisfatte · 1 non verificabile": conteggio letterale, non si inverte sulla posizione non accettabile. */
export function positionMatch(outcomes: RuleOutcome[]) {
  const verifiable = outcomes.filter(judged);
  const positive = verifiable.filter((o) => o === "met" || o === "detected").length;
  return {
    positive,
    judged: verifiable.length,
    notVerifiable: outcomes.filter((o) => o === "not_verifiable").length,
  };
}
