// Risposta in chat. Due implementazioni con la stessa firma:
//  - `extractive` (questa): nessuna AI, riporta i passaggi più pertinenti dei documenti con citazioni vere;
//  - `claude` (fase Backend): API Claude con i passaggi come documenti citabili e le fonti pubbliche.
// La forma del risultato è quella che salva `addMessage` e che la UI mostra.
import { bestSentence, rankChunks } from "@macalegge/shared";
import type { Citation } from "./store";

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
  citations: Citation[];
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
