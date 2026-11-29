// GitHub Models (piano gratuito, per prove con documenti inventati): API compatibile "chat/completions".
// Si attiva con MACALEGGE_AI=github. Il token di GitHub è aggiunto dal proxy dell'ambiente (segreto di rete);
// fuori dall'ambiente cloud si mette in GITHUB_MODELS_TOKEN.
// Non ci sono citazioni native: il modello riporta la frase esatta che cita e il programma tiene la citazione
// solo se quella frase si trova davvero nel testo della fonte.
import type { RuleOutcome } from "@macalegge/shared";
import type { AiAnswerPart, AiSource } from "./claude";

const ENDPOINT = "https://models.github.ai/inference/chat/completions";
export const GITHUB_MODEL = process.env.MACALEGGE_GITHUB_MODEL ?? "openai/gpt-4.1";

export class AiQuotaExceeded extends Error {}

async function chatJson<T>(system: string, user: string, maxTokens: number): Promise<T> {
  const r = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      // nell'ambiente cloud il proxy sostituisce questo valore con il token salvato
      authorization: `Bearer ${process.env.GITHUB_MODELS_TOKEN ?? "proxy-injected"}`,
    },
    body: JSON.stringify({
      model: GITHUB_MODEL, max_tokens: maxTokens, response_format: { type: "json_object" },
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (r.status === 429) throw new AiQuotaExceeded("quota gratuita di GitHub Models esaurita");
  if (!r.ok) throw new Error(`GitHub Models: HTTP ${r.status}`);
  const body = (await r.json().catch(() => null)) as { choices?: { message?: { content?: string } }[] } | null;
  const text = body?.choices?.[0]?.message?.content;
  if (!text) throw new Error("GitHub Models: risposta senza contenuto");
  return JSON.parse(text) as T;
}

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

const ANSWER_SYSTEM = `Sei l'assistente legale interno di uno studio italiano. Rispondi in italiano usando solo le fonti numerate (S1, S2...).
Rispondi in JSON: {"parts":[{"text":"una o due frasi","citations":[{"source":"S1","quote":"frase copiata parola per parola dalla fonte"}]}]}.
Ogni affermazione giuridica ha almeno una citazione; "quote" deve essere copiata esattamente dal testo della fonte, senza modifiche.
Se le fonti non bastano, dillo in una parte senza citazioni. Non inventare numeri di sentenze, articoli o date.`;

export async function githubAnswer(question: string, sources: AiSource[]): Promise<{ parts: AiAnswerPart[]; dropped: number }> {
  const listed = sources.map((s, i) => `[S${i + 1}] ${s.title}${s.note ? ` (${s.note})` : ""}\n${s.text}`).join("\n\n");
  const raw = await chatJson<unknown>(ANSWER_SYSTEM, `Fonti:\n\n${listed}\n\nDomanda: ${question}`, 3000);
  return verifyAnswer(raw, sources);
}

/** Pura: risposta del giudice -> esito di Macalegge, passaggi citati verificati per etichetta. */
export function parseJudgement(raw: unknown, kind: "starting" | "fallback" | "not_acceptable", passageIds: string[]):
  { outcome: RuleOutcome; reasoning: string; cite: string[] } {
  const r = raw as { outcome?: string; reasoning?: string; cited_passages?: unknown };
  const o = r?.outcome;
  const outcome: RuleOutcome = o === "satisfied" ? (kind === "not_acceptable" ? "not_detected" : "met")
    : o === "violated" ? (kind === "not_acceptable" ? "detected" : "not_met") : "not_verifiable";
  const cite = (Array.isArray(r?.cited_passages) ? r.cited_passages : [])
    .map((l: unknown) => passageIds[Number(String(l).replace(/^P/i, "")) - 1]).filter((x): x is string => !!x);
  // un giudizio senza passaggi citati non si accetta: diventa non verificabile
  if (outcome !== "not_verifiable" && !cite.length)
    return { outcome: "not_verifiable", reasoning: "Il modello non ha indicato su quali passaggi si basa: controlla tu.", cite: [] };
  return { outcome, reasoning: typeof r?.reasoning === "string" ? r.reasoning.slice(0, 800) : "", cite };
}

export async function githubJudgeRule(input: {
  topic: string; positionKind: "starting" | "fallback" | "not_acceptable"; rule: string; passages: { id: string; text: string }[];
}): Promise<{ outcome: RuleOutcome; reasoning: string; cite: string[] }> {
  if (!input.passages.length) return { outcome: "not_verifiable", reasoning: "Nessun passaggio del contratto riguarda questa regola.", cite: [] };
  const what = input.positionKind === "not_acceptable"
    ? 'La regola descrive una clausola che lo studio NON accetta: "violated" significa che il contratto la CONTIENE.'
    : 'La regola descrive una condizione voluta dallo studio: "satisfied" se il contratto la rispetta, "violated" se no.';
  const raw = await chatJson<unknown>(
    `Valuti contratti per uno studio legale italiano, una regola alla volta, solo sui passaggi forniti. Se non bastano rispondi "not_verifiable".
Rispondi in JSON: {"outcome":"satisfied|violated|not_verifiable","reasoning":"massimo tre frasi in italiano","cited_passages":["P1"]}.`,
    `Passaggi del contratto:\n\n${input.passages.map((p, i) => `[P${i + 1}]\n${p.text}`).join("\n\n")}\n\nTema: ${input.topic}\n${what}\nRegola: ${input.rule}`,
    800,
  );
  return parseJudgement(raw, input.positionKind, input.passages.map((p) => p.id));
}

export async function githubRewrite(input: { documentText: string; selection: string; instruction: string }): Promise<{ replacement: string; note: string }> {
  const raw = await chatJson<{ replacement?: string; note?: string }>(
    `Redigi atti e contratti per uno studio legale italiano. Riscrivi SOLO il passaggio selezionato seguendo l'istruzione, coerente con il resto del documento.
Rispondi in JSON: {"replacement":"nuovo testo del passaggio, testo semplice senza markdown","note":"una frase su cosa hai cambiato"}.`,
    `Documento (contesto, non modificarlo):\n\n${input.documentText.slice(0, 60_000)}\n\nPassaggio selezionato:\n«${input.selection}»\n\nIstruzione: ${input.instruction}`,
    3000,
  );
  if (!raw.replacement?.trim()) throw new Error("Riscrittura vuota");
  return { replacement: raw.replacement.trim(), note: raw.note ?? "" };
}
