// Claude per Macalegge: risposte con citazioni, giudizio delle regole della Review, riscrittura di un passaggio.
// Si attiva solo con ANTHROPIC_API_KEY nell'ambiente; senza, l'app resta in modalità di prova.
// Ogni fonte (passaggio, articolo, decisione) è un documento con citazioni attive: la citazione restituita
// indica il documento, cioè la fonte di Macalegge, così nessuna citazione può puntare a un testo che non abbiamo dato.
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { RuleOutcome } from "@macalegge/shared";

export const MODEL = process.env.MACALEGGE_MODEL ?? "claude-opus-5-5";
export const aiEnabled = () => !!process.env.ANTHROPIC_API_KEY;

let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic());

/** Ripiego lato server: se il modello rifiuta, la stessa richiesta passa a un modello di ripiego. */
const FALLBACK = { betas: ["server-side-fallback-2026-07-01"] as Anthropic.Beta.AnthropicBeta[], fallbacks: "default" as const };

export class AiRefusal extends Error {}

const SYSTEM = `Sei l'assistente legale interno di uno studio italiano. Rispondi in italiano, con il registro di un avvocato che scrive a un collega.
Usa solo le fonti fornite come documenti: ogni affermazione giuridica deve poggiare su una citazione. Se le fonti non bastano, dillo chiaramente e indica cosa manca, senza supplire con conoscenze generali.
Distingui sempre il testo della norma, la massima o la decisione, e la tua interpretazione. Non inventare numeri di sentenze, articoli o date.
Una fonte segnata come "dati di riepilogo" o "titolo dell'atto" non contiene il testo integrale: non trarne conclusioni sul merito.`;

export interface AiSource {
  key: string;     // id della fonte in Macalegge
  title: string;   // come appare nella citazione
  text: string;    // il testo che Claude può citare
  note?: string;   // es. "dati di riepilogo, testo integrale non letto"
}

export interface AiAnswerPart { text: string; cites: { key: string; cited: string }[] /* fonte e testo citato */ }

/** Risposta alla domanda con citazioni sulle fonti date. Restituisce il testo a pezzi, ognuno con le fonti che cita. */
export async function aiAnswer(question: string, sources: AiSource[]): Promise<AiAnswerPart[]> {
  const docs: Anthropic.Beta.BetaContentBlockParam[] = sources.map((s) => ({
    type: "document",
    source: { type: "content", content: [{ type: "text", text: s.text }] },
    title: s.title,
    context: s.note,
    citations: { enabled: true },
  }));
  const response = await anthropic().beta.messages.create({
    model: MODEL,
    max_tokens: 16000,
    ...FALLBACK,
    output_config: { effort: "high" },
    system: SYSTEM,
    messages: [{ role: "user", content: [...docs, { type: "text", text: question }] }],
  });
  if (response.stop_reason === "refusal") throw new AiRefusal(response.stop_details?.explanation ?? "richiesta rifiutata");
  return mapAnswer(response.content, sources);
}

/** Pura: blocchi di testo della risposta -> pezzi con le chiavi delle fonti citate (per document_index). */
export function mapAnswer(content: Anthropic.Beta.BetaContentBlock[], sources: AiSource[]): AiAnswerPart[] {
  const parts: AiAnswerPart[] = [];
  for (const b of content) {
    if (b.type !== "text") continue;
    const cites: AiAnswerPart["cites"] = [];
    for (const c of b.citations ?? []) {
      const key = "document_index" in c ? sources[c.document_index]?.key : undefined;
      if (key && !cites.some((x) => x.key === key)) cites.push({ key, cited: c.cited_text });
    }
    parts.push({ text: b.text, cites });
  }
  return parts;
}

// ------------------------------------------------------------------ giudice della Review

const Judgement = z.object({
  outcome: z.enum(["satisfied", "violated", "not_verifiable"]),
  reasoning: z.string(),
  cited_passages: z.array(z.string()),
});

export interface JudgePassage { id: string; text: string }

/** Giudica una regola sui passaggi del contratto. Il rischio del Topic non lo decide Claude: lo calcola il codice. */
export async function aiJudgeRule(input: {
  topic: string; positionKind: "starting" | "fallback" | "not_acceptable"; rule: string; passages: JudgePassage[];
}): Promise<{ outcome: RuleOutcome; reasoning: string; cite: string[] }> {
  if (!input.passages.length) return { outcome: "not_verifiable", reasoning: "Nessun passaggio del contratto riguarda questa regola.", cite: [] };
  const labels = input.passages.map((p, i) => `P${i + 1}`);
  const contract = input.passages.map((p, i) => `[${labels[i]}]\n${p.text}`).join("\n\n");
  const what = input.positionKind === "not_acceptable"
    ? "La regola descrive una clausola che lo studio NON accetta. \"violated\" significa che il contratto CONTIENE quella clausola."
    : "La regola descrive una condizione che lo studio vuole. \"satisfied\" significa che il contratto la rispetta, \"violated\" che non la rispetta.";
  const response = await anthropic().beta.messages.parse({
    model: MODEL,
    max_tokens: 4000,
    ...FALLBACK,
    output_config: { effort: "medium", format: betaZodOutputFormat(Judgement) },
    system: `Valuti contratti per uno studio legale italiano. Giudichi una sola regola alla volta, solo sui passaggi forniti.
Usa "not_verifiable" quando i passaggi non permettono di decidere: non dedurre ciò che il testo non dice. La motivazione è in italiano, al massimo tre frasi, e richiama le parole del contratto.`,
    messages: [{
      role: "user",
      content: [
        // i passaggi del contratto si ripetono per ogni regola dello stesso tema: in cache
        { type: "text", text: `Passaggi del contratto:\n\n${contract}`, cache_control: { type: "ephemeral" } },
        { type: "text", text: `Tema: ${input.topic}\n${what}\nRegola: ${input.rule}\n\nIn cited_passages indica le etichette (P1, P2...) dei passaggi su cui ti basi.` },
      ],
    }],
  });
  if (response.stop_reason === "refusal") throw new AiRefusal(response.stop_details?.explanation ?? "richiesta rifiutata");
  const j = response.parsed_output;
  if (!j) throw new Error("Risposta del giudice non leggibile");
  const cite = j.cited_passages.map((l) => input.passages[labels.indexOf(l.trim())]?.id).filter((x): x is string => !!x);
  return { outcome: toOutcome(j.outcome, input.positionKind), reasoning: j.reasoning, cite };
}

/** Pura: esito del modello -> esito di Macalegge (sulla posizione non accettabile, "violated" = clausola rilevata). */
export function toOutcome(o: z.infer<typeof Judgement>["outcome"], kind: "starting" | "fallback" | "not_acceptable"): RuleOutcome {
  if (o === "not_verifiable") return "not_verifiable";
  if (kind === "not_acceptable") return o === "violated" ? "detected" : "not_detected";
  return o === "satisfied" ? "met" : "not_met";
}

// ------------------------------------------------------------------ riscrittura nell'editor

const Rewrite = z.object({ replacement: z.string(), note: z.string() });

/** Riscrive solo il passaggio selezionato, leggendo il resto della bozza come contesto. Testo semplice, senza markdown. */
export async function aiRewrite(input: { documentText: string; selection: string; instruction: string }): Promise<{ replacement: string; note: string }> {
  const response = await anthropic().beta.messages.parse({
    model: MODEL,
    max_tokens: 8000,
    ...FALLBACK,
    output_config: { effort: "medium", format: betaZodOutputFormat(Rewrite) },
    system: `Redigi atti e contratti per uno studio legale italiano. Riscrivi SOLO il passaggio selezionato seguendo l'istruzione, coerente con il resto del documento (termini definiti, parti, numerazione).
"replacement" è il nuovo testo del passaggio, in testo semplice senza markdown. "note" spiega in una frase cosa hai cambiato.`,
    messages: [{
      role: "user",
      content: [
        { type: "text", text: `Documento completo (contesto, non modificarlo):\n\n${input.documentText}`, cache_control: { type: "ephemeral" } },
        { type: "text", text: `Passaggio selezionato:\n«${input.selection}»\n\nIstruzione: ${input.instruction}` },
      ],
    }],
  });
  if (response.stop_reason === "refusal") throw new AiRefusal(response.stop_details?.explanation ?? "richiesta rifiutata");
  const r = response.parsed_output;
  if (!r) throw new Error("Riscrittura non leggibile");
  return r;
}
