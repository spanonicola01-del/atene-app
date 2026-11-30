// Servizi AI senza citazioni native (GitHub Models, Gemini): rispondono in JSON e il programma verifica.
// Una citazione si tiene solo se la frase riportata dal modello si trova davvero nel testo della fonte;
// un giudizio della Review senza passaggi citati diventa "non verificabile".
// Ogni servizio fornisce solo il "trasporto" (ChatJson); prompt e verifiche sono qui, uguali per tutti.
import type { RuleOutcome } from "@macalegge/shared";
import type { AiAnswerPart, AiSource } from "./claude";

export class AiQuotaExceeded extends Error {}

/** Manda istruzioni di sistema e messaggio, restituisce il testo JSON della risposta.
 *  `schema` (JSON Schema) obbliga il servizio a rispettare la forma; il contenuto si verifica comunque qui. */
export type ChatJson = (system: string, user: string, maxTokens: number, schema: JsonSchema) => Promise<string>;
export type JsonSchema = { name: string; schema: Record<string, unknown> };

const str = { type: "string" };
const obj = (properties: Record<string, unknown>) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
export const SCHEMAS = {
  answer: { name: "risposta", schema: obj({ parts: { type: "array", items: obj({
    text: str, citations: { type: "array", items: obj({ source: str, quote: str }) } }) } }) },
  judge: { name: "giudizio", schema: obj({ outcome: { type: "string", enum: ["satisfied", "violated", "not_verifiable"] },
    reasoning: str, cited_passages: { type: "array", items: str } }) },
  rewrite: { name: "riscrittura", schema: obj({ replacement: str, note: str }) },
} satisfies Record<string, JsonSchema>;
type Kind = "starting" | "fallback" | "not_acceptable";

const norm = (s: string) => s.toLowerCase().normalize("NFC").replace(/[«»"“”'’]/g, "").replace(/\s+/g, " ").trim();

/** Pura: tiene solo le citazioni la cui frase compare davvero nella fonte indicata. */
export function verifyAnswer(raw: unknown, sources: AiSource[]): { parts: AiAnswerPart[]; dropped: number } {
  const parts: AiAnswerPart[] = [];
  let dropped = 0;
  const list = (raw as { parts?: unknown })?.parts;
  if (!Array.isArray(list)) return { parts, dropped };
  for (const p of list) {
    const text = typeof p?.text === "string" ? p.text : "";
    if (!text.trim()) continue;
    const cites: AiAnswerPart["cites"] = [];
    for (const c of Array.isArray(p?.citations) ? p.citations : []) {
      const idx = Number(String(c?.source ?? "").replace(/^S/i, "")) - 1;
      const src = sources[idx];
      const quote = typeof c?.quote === "string" ? c.quote : "";
      if (src && quote.trim().length >= 12 && norm(src.text).includes(norm(quote))) {
        if (!cites.some((x) => x.key === src.key)) cites.push({ key: src.key, cited: quote.trim() });
      } else dropped++;
    }
    parts.push({ text: (parts.length ? " " : "") + text.trim(), cites });
  }
  return { parts, dropped };
}

/** Pura: risposta del giudice -> esito di Macalegge, passaggi citati verificati per etichetta. */
export function parseJudgement(raw: unknown, kind: Kind, passageIds: string[]): { outcome: RuleOutcome; reasoning: string; cite: string[] } {
  const r = raw as { outcome?: string; reasoning?: string; cited_passages?: unknown };
  const o = r?.outcome;
  const outcome: RuleOutcome = o === "satisfied" ? (kind === "not_acceptable" ? "not_detected" : "met")
    : o === "violated" ? (kind === "not_acceptable" ? "detected" : "not_met") : "not_verifiable";
  const cite = (Array.isArray(r?.cited_passages) ? r.cited_passages : [])
    .map((l: unknown) => passageIds[Number(String(l).replace(/^P/i, "")) - 1]).filter((x): x is string => !!x);
  if (outcome !== "not_verifiable" && !cite.length)
    return { outcome: "not_verifiable", reasoning: "Il modello non ha indicato su quali passaggi si basa: controlla tu.", cite: [] };
  return { outcome, reasoning: typeof r?.reasoning === "string" ? r.reasoning.slice(0, 800) : "", cite };
}

const ANSWER_SYSTEM = `Sei l'assistente legale interno di uno studio italiano. Rispondi in italiano usando solo le fonti numerate (S1, S2...).
Rispondi in JSON: {"parts":[{"text":"una o due frasi","citations":[{"source":"S1","quote":"frase copiata parola per parola dalla fonte"}]}]}.
Ogni affermazione giuridica ha almeno una citazione; "quote" deve essere copiata esattamente dal testo della fonte, senza modifiche.
Se le fonti non bastano, dillo in una parte senza citazioni. Non inventare numeri di sentenze, articoli o date.`;

const JUDGE_SYSTEM = `Valuti contratti per uno studio legale italiano, una regola alla volta, solo sui passaggi forniti. Se non bastano rispondi "not_verifiable".
Rispondi in JSON: {"outcome":"satisfied|violated|not_verifiable","reasoning":"massimo tre frasi in italiano","cited_passages":["P1"]}.`;

const REWRITE_SYSTEM = `Redigi atti e contratti per uno studio legale italiano. Riscrivi SOLO il passaggio selezionato seguendo l'istruzione, coerente con il resto del documento.
Rispondi in JSON: {"replacement":"nuovo testo del passaggio, testo semplice senza markdown","note":"una frase su cosa hai cambiato"}.`;

const parse = (text: string): unknown => JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ""));

export function jsonProvider(chat: ChatJson) {
  return {
    async answer(question: string, sources: AiSource[]) {
      const listed = sources.map((s, i) => `[S${i + 1}] ${s.title}${s.note ? ` (${s.note})` : ""}\n${s.text}`).join("\n\n");
      return verifyAnswer(parse(await chat(ANSWER_SYSTEM, `Fonti:\n\n${listed}\n\nDomanda: ${question}`, 3000, SCHEMAS.answer)), sources);
    },
    async judgeRule(input: { topic: string; positionKind: Kind; rule: string; passages: { id: string; text: string }[] }) {
      if (!input.passages.length) return { outcome: "not_verifiable" as const, reasoning: "Nessun passaggio del contratto riguarda questa regola.", cite: [] };
      const what = input.positionKind === "not_acceptable"
        ? 'La regola descrive una clausola che lo studio NON accetta: "violated" significa che il contratto la CONTIENE.'
        : 'La regola descrive una condizione voluta dallo studio: "satisfied" se il contratto la rispetta, "violated" se no.';
      const user = `Passaggi del contratto:\n\n${input.passages.map((p, i) => `[P${i + 1}]\n${p.text}`).join("\n\n")}\n\nTema: ${input.topic}\n${what}\nRegola: ${input.rule}`;
      return parseJudgement(parse(await chat(JUDGE_SYSTEM, user, 800, SCHEMAS.judge)), input.positionKind, input.passages.map((p) => p.id));
    },
    async rewrite(input: { documentText: string; selection: string; instruction: string }) {
      const user = `Documento (contesto, non modificarlo):\n\n${input.documentText.slice(0, 60_000)}\n\nPassaggio selezionato:\n«${input.selection}»\n\nIstruzione: ${input.instruction}`;
      const raw = parse(await chat(REWRITE_SYSTEM, user, 3000, SCHEMAS.rewrite)) as { replacement?: string; note?: string };
      if (!raw?.replacement?.trim()) throw new Error("Riscrittura vuota");
      return { replacement: raw.replacement.trim(), note: raw.note ?? "" };
    },
  };
}
