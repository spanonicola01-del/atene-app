// Motore della Review: per ogni regola trova i passaggi pertinenti e chiede un giudizio al "giudice".
// Il rischio del Topic NON lo decide il giudice: lo calcola topicRisk dagli esiti delle regole.
import { bestSentence, rankChunks, topicRisk, type PositionKind, type RuleOutcome } from "@macalegge/shared";
import type { Citation } from "./store";
import type { Playbook, Position, Rule, Topic, TopicResult } from "./review-types";
import { aiErrorMessage, aiProvider, judgeRule } from "./ai";

export interface Passage {
  id: string;
  document_id: string;
  page: number;
  char_start: number;
  text: string;
  document: { name: string };
}

export interface JudgeInput { topic: Topic; position: Position; rule: Rule; passages: Passage[] }
export interface Judgement { outcome: RuleOutcome; reasoning: string; cite: string[] /* id dei passaggi */ }
export interface Judge { name: "extractive" | "claude" | "gemini" | "github"; judge(input: JudgeInput): Promise<Judgement> }

/** Modalità di prova: trova i passaggi ma non giudica. Mai un esito inventato. */
export const extractiveJudge: Judge = {
  name: "extractive",
  async judge({ passages }) {
    if (passages.length === 0) {
      return { outcome: "not_verifiable", reasoning: "Nessun passaggio del contratto riguarda questa regola.", cite: [] };
    }
    return {
      outcome: "not_verifiable",
      reasoning: "Modalità di prova: questi sono i passaggi da controllare. Il giudizio sulla regola arriva con l'AI.",
      cite: passages.slice(0, 2).map((p) => p.id),
    };
  },
};

/** Giudice con l'AI configurata. Se una regola non si riesce a giudicare, resta "non verificabile" con il motivo: la Review continua. */
export const aiJudge: Judge = {
  get name() { return aiProvider() ?? "claude"; },
  async judge({ topic, position, rule, passages }) {
    try {
      return await judgeRule({ topic: topic.name, positionKind: position.kind, rule: rule.text,
        passages: passages.map((p) => ({ id: p.id, text: p.text })) });
    } catch (e) {
      console.error(`giudizio della regola «${rule.text}» non riuscito:`, e);
      return { outcome: "not_verifiable", cite: passages.slice(0, 2).map((p) => p.id),
        reasoning: `Giudizio non disponibile (${aiErrorMessage(e)}): controlla i passaggi citati.` };
    }
  },
};

const PER_RULE = 3;
const TOPIC_COVERAGE = 0.5;

export async function runReview(playbook: Playbook, passages: Passage[], judge: Judge): Promise<TopicResult[]> {
  const out: TopicResult[] = [];
  for (const topic of playbook.topics) {
    // l'ordine è quello del playbook: partenza, ripieghi, non accettabile
    const order: Record<PositionKind, number> = { starting: 0, fallback: 1, not_acceptable: 2 };
    const positions = [...topic.positions].sort((a, b) => order[a.kind] - order[b.kind]);
    // il tema c'è se almeno un passaggio copre metà del peso delle parole del nome del Topic
    const anyFound = rankChunks(topic.name, passages, 1, TOPIC_COVERAGE).length > 0;
    let n = 0;
    const rules: TopicResult["rules"] = [];

    for (const position of positions) {
      for (const rule of position.rules) {
        // tema assente: nessun passaggio da citare, anche se qualche parola generica coincide
        const found = anyFound ? rankChunks(`${topic.name} ${rule.text}`, passages, PER_RULE).map((r) => r.item) : [];
        const j = await judge.judge({ topic, position, rule, passages: found });
        const byId = new Map(found.map((p) => [p.id, p]));
        const citations = j.cite.map((cid) => byId.get(cid)).filter((p): p is Passage => !!p)
          .map((p) => toCitation(`${topic.name} ${rule.text}`, p, ++n));
        rules.push({ rule_id: rule.id, position_id: position.id, outcome: j.outcome, reasoning: j.reasoning, citations });
      }
    }

    const risk = topicRisk({
      positions: positions.map((p) => ({ kind: p.kind, outcomes: rules.filter((r) => r.position_id === p.id).map((r) => r.outcome) })),
      nothingFound: !anyFound,
    });
    out.push({ topic_id: topic.id, risk, nothing_found: !anyFound, reasoning: topicReasoning(risk, rules.length, rules.filter((r) => r.outcome === "not_verifiable").length), rules });
  }
  return out;
}

function toCitation(query: string, p: Passage, number: number): Citation {
  const s = bestSentence(query, p.text);
  return {
    number, used: true, kind: "document", document_id: p.document_id, chunk_id: p.id, title: p.document.name,
    page: p.page, start: p.char_start + s.start, end: p.char_start + s.end, passage: s.text,
  };
}

function topicReasoning(risk: TopicResult["risk"], ruleCount: number, unjudged: number): string {
  switch (risk) {
    case "none": return "La posizione di partenza è rispettata.";
    case "medium": return "La posizione di partenza non è rispettata, ma regge una posizione di ripiego.";
    case "high": return "Il contratto contiene una clausola non accettabile, oppure non regge né la partenza né un ripiego.";
    case "not_found": return "Il contratto non contiene nulla su questo tema.";
    case "pending": return "Valutazione in corso.";
    default: return unjudged >= ruleCount
      ? `Nessuna delle ${ruleCount} regole è stata giudicata: controlla i passaggi citati.`
      : `${unjudged} ${unjudged === 1 ? "regola non è stata giudicata" : "regole non sono state giudicate"} e nessuna regola giudicata smentisce la posizione: controlla i passaggi citati prima di decidere.`;
  }
}
