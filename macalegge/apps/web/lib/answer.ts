// Risposta in chat. Due implementazioni con la stessa firma:
//  - `extractive` (questa): nessuna AI, riporta i passaggi più pertinenti dei documenti con citazioni vere;
//  - `claude` (fase Backend): API Claude con i passaggi come documenti citabili e le fonti pubbliche.
// La forma del risultato è quella che salva `addMessage` e che la UI mostra.
import { bestSentence, chunkPages, rankChunks } from "@macalegge/shared";
import type { CaseCitation, ChatCitation, Citation } from "./store";
import { citeLabel, type Decision } from "./caselaw/types";
import type { NormHit } from "./norms/fetch";

export interface Passage {
  id: string;
  document_id: string;
  page: number;
  char_start: number;
  text: string;
  document: { name: string };
}

export interface Answer {
  content: string; // testo con segnaposti [[n]] dove va la citazione n
  citations: ChatCitation[];
  steps: string[];
  grounded: boolean;
}

export const ANSWER_MODE = "extractive" as const;

export function answerFromDocuments(question: string, passages: Passage[]): Answer {
  const steps = [`Cercato nei documenti della pratica (${new Set(passages.map((p) => p.document_id)).size} documenti pronti)`];
  const ranked = rankChunks(question, passages, 6);
  // al massimo 3 citazioni usate, una per passaggio; le altre restano "anche pertinenti"
  const used = ranked.slice(0, 3);
  const extra = ranked.slice(3);

  if (used.length === 0) {
    steps.push("Nessun passaggio pertinente trovato");
    return {
      content: passages.length
        ? "Non ho trovato passaggi pertinenti nei documenti di questa pratica. Prova con termini diversi, oppure carica il documento che contiene la risposta."
        : "In questa pratica non ci sono ancora documenti pronti da consultare. Carica un PDF o un file di testo dalla pagina File.",
      citations: [],
      steps,
      grounded: false,
    };
  }

  steps.push(`Letti ${ranked.length} passaggi pertinenti`);
  const toCitation = (p: Passage, number: number, isUsed: boolean): Citation => {
    const s = bestSentence(question, p.text);
    // offset della frase nel testo della pagina = inizio del passaggio + offset nella frase
    return {
      number, used: isUsed, kind: "document", document_id: p.document_id, chunk_id: p.id,
      title: p.document.name, page: p.page, start: p.char_start + s.start, end: p.char_start + s.end,
      passage: s.text,
    };
  };
  const citations = [
    ...used.map((r, i) => toCitation(r.item, i + 1, true)),
    ...extra.map((r, i) => toCitation(r.item, used.length + i + 1, false)),
  ];

  // nel testo della risposta il passaggio va su una riga; la citazione conserva il testo esatto
  const lines = citations.filter((c) => c.used).map((c) => `«${c.passage.replace(/\s+/g, " ")}» [[${c.number}]]`);
  const content =
    (used.length === 1 ? "Nei documenti della pratica ho trovato questo passaggio pertinente:" : "Nei documenti della pratica ho trovato questi passaggi pertinenti:") +
    "\n\n" + lines.join("\n\n") +
    "\n\nModalità di prova: la risposta riporta i passaggi senza interpretarli. L'analisi con l'AI arriva con la chiave API.";
  return { content, citations, steps, grounded: true };
}

/** Divide il testo in parti di testo e di citazione, per la UI. */
export function splitCitations(content: string): ({ type: "text"; text: string } | { type: "cite"; n: number })[] {
  const out: ({ type: "text"; text: string } | { type: "cite"; n: number })[] = [];
  const re = /\[\[(\d+)\]\]/g;
  let last = 0;
  for (let m = re.exec(content); m; m = re.exec(content)) {
    if (m.index > last) out.push({ type: "text", text: content.slice(last, m.index) });
    out.push({ type: "cite", n: Number(m[1]) });
    last = m.index + m[0].length;
  }
  if (last < content.length) out.push({ type: "text", text: content.slice(last) });
  return out;
}

// ------------------------------------------------------------------ documenti della pratica + giurisprudenza pubblica

/** Il passaggio di una decisione da citare: dal testo integrale se c'è, altrimenti da oggetto ed esito. */
export function decisionPassage(question: string, d: Decision): { passage: string; full_text_read: boolean; headnote?: string } {
  // la massima ufficiale è il principio di diritto già riassunto dalla Corte: si preferisce al testo
  if (d.headnotes?.length) {
    const ranked = rankChunks(question, d.headnotes.map((h) => ({ ...h, text: `${h.title} ${h.text}` })), 1)[0]?.item;
    if (ranked) {
      const h = d.headnotes.find((x) => x.number === ranked.number)!;
      // la massima enuncia il principio all'inizio: se è lunga si taglia lì, a fine parola, mai da metà frase
      const text = h.text.replace(/\s+/g, " ");
      const passage = text.length > 600 ? `${text.slice(0, 600).replace(/\s+\S*$/, "")}…` : text;
      return { passage, full_text_read: true, headnote: h.number };
    }
  }
  if (d.full_text) {
    const chunks = chunkPages([{ page: 1, text: d.full_text }]);
    const best = rankChunks(question, chunks, 1)[0]?.item ?? chunks[0];
    if (best) return { passage: bestSentence(question, best.text).text.replace(/\s+/g, " "), full_text_read: true };
  }
  const summary = [d.subject, d.outcome && `Esito: ${d.outcome}`].filter(Boolean).join(". ");
  return { passage: summary.replace(/\s+/g, " ") || "Nessun dato di riepilogo pubblicato.", full_text_read: false };
}

const fmtDate = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : null);

export function answerWithSources(question: string, passages: Passage[], decisions: Decision[], searched: string[], norms: NormHit[] = []): Answer {
  const docs = passages.length || searched.includes("Documenti della pratica")
    ? answerFromDocuments(question, passages) : { content: "", citations: [] as ChatCitation[], steps: [], grounded: false };
  const docCites = docs.grounded ? docs.citations : [];
  const steps = [`Cercato in: ${searched.join(", ") || "nessuna fonte"}`];
  if (docs.grounded) steps.push(`Documenti: ${docCites.filter((c) => c.used).length} passaggi citati`);

  const normCites: CaseCitation[] = norms.slice(0, 4).map((n, i) => ({
    number: docCites.length + i + 1, used: true, kind: "norm", decision_id: n.id, title: n.title, url: n.url,
    passage: n.full_text_read && n.passage.length > 600 ? bestSentence(question, n.passage).text : n.passage,
    date: n.vigenza, full_text_read: n.full_text_read,
  }));
  if (norms.length) steps.push(`Normativa: ${normCites.length} ${normCites.length === 1 ? "atto" : "atti"}`);
  const caseCites: CaseCitation[] = decisions.slice(0, 4).map((d, i) => {
    const p = decisionPassage(question, d);
    return { number: docCites.length + normCites.length + i + 1, used: true, kind: "case_law", decision_id: d.id, title: citeLabel(d),
      url: d.source_url, passage: p.passage, date: fmtDate(d.published_on), full_text_read: p.full_text_read, headnote: p.headnote };
  });
  if (decisions.length) steps.push(`Giurisprudenza: ${caseCites.length} decisioni pertinenti`);

  const parts: string[] = [];
  if (docs.grounded) {
    parts.push("Nei documenti della pratica:");
    parts.push(...docCites.filter((c) => c.used).map((c) => `«${c.passage.replace(/\s+/g, " ")}» [[${c.number}]]`));
  }
  if (normCites.length) {
    parts.push("Nella normativa:");
    parts.push(...normCites.map((c) => `${c.title}${c.date ? ` (${c.date})` : ""}: «${c.passage}»${c.full_text_read ? "" : " (titolo dell'atto, testo non letto)"} [[${c.number}]]`));
  }
  if (caseCites.length) {
    parts.push("Nella giurisprudenza:");
    parts.push(...caseCites.map((c) => `${c.title}${c.headnote ? `, massima n. ${c.headnote}` : ""}${c.date ? ` (${c.date})` : ""}: «${c.passage}»${c.full_text_read ? "" : " (dati di riepilogo, testo integrale non letto)"} [[${c.number}]]`));
  }
  if (!parts.length) {
    return {
      content: searched.length
        ? `Non ho trovato nulla di pertinente in: ${searched.join(", ")}. Prova con termini diversi o attiva altre fonti.`
        : "Nessuna fonte attiva: scegli almeno una fonte sotto la casella di testo.",
      citations: [], steps: [...steps, "Nessun risultato pertinente"], grounded: false,
    };
  }
  parts.push("Modalità di prova: riporto i passaggi senza interpretarli. L'analisi con l'AI arriva con la chiave API.");
  return { content: parts.join("\n\n"), citations: [...docCites, ...normCites, ...caseCites], steps, grounded: true };
}

/** Ricerche esterne aperte nel browser di chi legge: Altalex (sito privato, Wolters Kluwer) e Cassazione
 *  (ItalGiure SentenzeWeb, che non risponde ai server ma sì ai browser). Solo collegamenti: nessun contenuto
 *  letto o copiato da Macalegge. Le parole viaggiano nell'indirizzo: il link lo dice prima del clic. */
const searchTerms = (question: string) => question.replace(/\s+/g, " ").trim().slice(0, 200).trim();

export function altalexSearchUrl(question: string): string | null {
  const q = searchTerms(question);
  return q ? `https://www.altalex.com/cerca?query=${encodeURIComponent(q)}` : null;
}

export function cassazioneSearchUrl(question: string): string | null {
  const q = searchTerms(question);
  return q ? `https://www.italgiure.giustizia.it/sncass/sncass.php?q=${encodeURIComponent(q)}&tipo=massime` : null;
}
