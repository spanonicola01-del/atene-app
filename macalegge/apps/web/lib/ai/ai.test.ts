// Parti pure del collegamento con Claude. Le risposte qui sotto hanno la forma documentata dell'API
// (blocchi di testo con citazioni per document_index); non simulano il comportamento del modello.
import { describe, expect, it } from "vitest";
import type Anthropic from "@anthropic-ai/sdk";
import { assembleAnswer, buildSources } from "./answer-ai";
import { mapAnswer, toOutcome } from "./claude";
import { mapCorte } from "../caselaw/sources";

const passage = { id: "c1", document_id: "d1", page: 2, char_start: 100,
  text: "La parte conduttrice può recedere per gravi motivi. Il preavviso è di almeno sei mesi.", document: { name: "contratto.pdf" } };
const norm = { id: "it:urn:x~art27", title: "art. 27 l. 392/1978 (Durata della locazione)", url: "https://www.normattiva.it/uri-res/N2Ls?x",
  passage: "La durata delle locazioni non può essere inferiore a sei anni.", vigenza: "in vigore dal 21/06/2011", full_text_read: true };
const corte = mapCorte({ numero_pronuncia: 10, anno_pronuncia: 2025, testo: "Sul recesso del conduttore." });

const block = (text: string, docs: [number, string][] = []) =>
  ({ type: "text", text, citations: docs.map(([i, t]) => ({ type: "content_block_location", document_index: i, cited_text: t, document_title: null, start_block_index: 0, end_block_index: 1 })) }) as unknown as Anthropic.Beta.BetaContentBlock;

describe("citazioni di Claude", () => {
  const entries = buildSources("preavviso recesso", [passage], [norm], [corte]);
  const sources = entries.map((e) => e.source);

  it("una fonte per passaggio, norma e decisione, con note sui limiti", () => {
    expect(sources.map((s) => s.key)).toEqual(["doc:c1", "norm:it:urn:x~art27", "dec:corte_costituzionale:2025:10"]);
    expect(sources[1].note).toBe("in vigore dal 21/06/2011 (testo vigente)");
  });

  it("document_index -> chiave della fonte, con il testo citato; ignora indici inesistenti", () => {
    const parts = mapAnswer([block("Il preavviso è di sei mesi.", [[0, "Il preavviso è di almeno sei mesi."], [7, "x"]]), { type: "thinking", thinking: "" } as never], sources);
    expect(parts).toEqual([{ text: "Il preavviso è di sei mesi.", cites: [{ key: "doc:c1", cited: "Il preavviso è di almeno sei mesi." }] }]);
  });

  it("numera in ordine di lettura, riusa il numero di una fonte già citata, evidenzia il testo citato", () => {
    const parts = mapAnswer([
      block("Il contratto prevede sei mesi di preavviso.", [[0, "Il preavviso è di almeno sei mesi."]]),
      block(" La legge fissa una durata minima di sei anni.", [[1, "non può essere inferiore a sei anni"]]),
      block(" Lo stesso preavviso torna più avanti.", [[0, "Il preavviso è di almeno sei mesi."]]),
    ], sources);
    const a = assembleAnswer(parts, entries, ["Cercato in: tutto"]);
    expect(a.content).toBe("Il contratto prevede sei mesi di preavviso. [[1]] La legge fissa una durata minima di sei anni. [[2]] Lo stesso preavviso torna più avanti. [[1]]");
    expect(a.citations.map((c) => [c.number, c.kind, c.used])).toEqual([[1, "document", true], [2, "norm", true], [3, "case_law", false]]);
    const doc = a.citations[0] as import("../store").Citation;
    expect(passage.text.slice(doc.start - passage.char_start, doc.end - passage.char_start)).toBe("Il preavviso è di almeno sei mesi.");
    expect(a.grounded).toBe(true);
    expect(a.steps.at(-1)).toBe("Analisi con Claude: 2 fonti citate");
  });

  it("senza citazioni la risposta non è fondata", () => {
    expect(assembleAnswer(mapAnswer([block("Non lo so.")], sources), entries, []).grounded).toBe(false);
  });
});

describe("esiti del giudice", () => {
  it("su partenza e ripiego: soddisfatta / non soddisfatta", () => {
    expect(toOutcome("satisfied", "starting")).toBe("met");
    expect(toOutcome("violated", "fallback")).toBe("not_met");
  });
  it("sulla posizione non accettabile 'violated' significa clausola rilevata", () => {
    expect(toOutcome("violated", "not_acceptable")).toBe("detected");
    expect(toOutcome("satisfied", "not_acceptable")).toBe("not_detected");
  });
  it("non verificabile resta tale", () => {
    expect(toOutcome("not_verifiable", "not_acceptable")).toBe("not_verifiable");
  });
});
