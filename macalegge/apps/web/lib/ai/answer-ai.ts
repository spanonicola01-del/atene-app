// Ponte tra le fonti di Macalegge e la risposta di Claude. Funzioni pure, testate senza rete.
import { bestSentence, rankChunks } from "@macalegge/shared";
import type { Answer, Passage } from "../answer";
import { decisionPassage } from "../answer";
import { citeLabel, type Decision } from "../caselaw/types";
import type { NormHit } from "../norms/fetch";
import type { CaseCitation, ChatCitation, Citation } from "../store";
import type { AiAnswerPart, AiSource } from "./claude";

/** Una fonte per Claude e, accanto, come diventa una citazione di Macalegge quando viene citata. */
export interface SourceEntry { source: AiSource; toCitation: (n: number, used: boolean, cited?: string) => ChatCitation }

const fmtDate = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : null);
const MAX_SOURCE_CHARS = 6000;

export function buildSources(question: string, passages: Passage[], norms: NormHit[], decisions: Decision[]): SourceEntry[] {
  const out: SourceEntry[] = [];
  for (const r of rankChunks(question, passages, 6)) {
    const p = r.item;
    out.push({
      source: { key: `doc:${p.id}`, title: `${p.document.name}, pagina ${p.page}`, text: p.text },
      toCitation: (n, used, cited): Citation => {
        // si evidenzia il testo citato da Claude se lo troviamo nel passaggio, altrimenti la frase più vicina alla domanda
        const at = cited ? p.text.indexOf(cited.trim()) : -1;
        const s = at >= 0 ? { start: at, end: at + cited!.trim().length, text: cited!.trim() } : bestSentence(question, p.text);
        return { number: n, used, kind: "document", document_id: p.document_id, chunk_id: p.id, title: p.document.name,
          page: p.page, start: p.char_start + s.start, end: p.char_start + s.end, passage: s.text };
      },
    });
  }
  for (const h of norms) {
    out.push({
      source: { key: `norm:${h.id}`, title: h.title, text: h.passage.slice(0, MAX_SOURCE_CHARS),
        note: h.full_text_read ? `${h.vigenza ?? ""} (testo vigente)`.trim() : "solo titolo dell'atto, testo non letto" },
      toCitation: (n, used, cited): CaseCitation => ({ number: n, used, kind: "norm", decision_id: h.id, title: h.title, url: h.url,
        passage: (cited ?? h.passage).replace(/\s+/g, " ").slice(0, 700), date: h.vigenza, full_text_read: h.full_text_read }),
    });
  }
  for (const d of decisions) {
    const p = decisionPassage(question, d);
    // a Claude si dà più contesto del singolo passaggio: le massime, oppure l'inizio del testo
    const text = d.headnotes?.length ? d.headnotes.map((h) => `Massima n. ${h.number} — ${h.title}\n${h.text}`).join("\n\n")
      : (d.full_text ?? [d.subject, d.outcome && `Esito: ${d.outcome}`].filter(Boolean).join(". "));
    out.push({
      source: { key: `dec:${d.id}`, title: `${citeLabel(d)}${d.published_on ? ` (${fmtDate(d.published_on)})` : ""}`, text: text.slice(0, MAX_SOURCE_CHARS),
        note: p.full_text_read ? undefined : "dati di riepilogo, testo integrale non letto" },
      toCitation: (n, used, cited): CaseCitation => ({ number: n, used, kind: "case_law", decision_id: d.id, title: citeLabel(d), url: d.source_url,
        passage: (cited ?? p.passage).replace(/\s+/g, " ").slice(0, 700), date: fmtDate(d.published_on), full_text_read: p.full_text_read, headnote: p.headnote }),
    });
  }
  return out;
}

/** Testo di Claude + citazioni -> risposta di Macalegge con segnaposti [[n]] numerati in ordine di lettura. */
export function assembleAnswer(parts: AiAnswerPart[], entries: SourceEntry[], steps: string[], by = "Claude"): Answer {
  const byKey = new Map(entries.map((e) => [e.source.key, e]));
  const numbers = new Map<string, number>();
  const citations: ChatCitation[] = [];
  let content = "";
  for (const part of parts) {
    content += part.text;
    for (const c of part.cites) {
      const e = byKey.get(c.key);
      if (!e) continue;
      if (!numbers.has(c.key)) {
        numbers.set(c.key, numbers.size + 1);
        citations.push(e.toCitation(numbers.size, true, c.cited));
      }
      content += ` [[${numbers.get(c.key)}]]`;
    }
  }
  // fonti date ma non citate: restano come "anche pertinenti"
  for (const e of entries) if (!numbers.has(e.source.key)) citations.push(e.toCitation(citations.length + 1, false));
  const used = citations.filter((c) => c.used).length;
  return { content: content.trim(), citations, steps: [...steps, `Analisi con ${by}: ${used} ${used === 1 ? "fonte citata" : "fonti citate"}`], grounded: used > 0 };
}
