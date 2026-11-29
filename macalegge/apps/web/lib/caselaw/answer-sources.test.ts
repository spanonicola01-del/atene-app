import { describe, expect, it } from "vitest";
import { answerWithSources, decisionPassage, splitCitations } from "../answer";
import { mapCorte, mapOpenGA } from "./sources";

const corte = mapCorte({ numero_pronuncia: 10, anno_pronuncia: 2025, data_deposito: "03/02/2025",
  testo: "Premessa sul giudizio.\n\nIl recesso del conduttore per gravi motivi richiede un preavviso di sei mesi. Altra frase." });
const tar = mapOpenGA({ NUMERO_PROVVEDIMENTO: 202600005, NOME_SEDE: "TAR LAZIO - ROMA", ESITO_PROVVEDIMENTO: "ACCOGLIE",
  OGGETTO_RICORSO: "annullamento dell'esclusione dal campionato" }, "tar-lazio-sentenze")!;
const passage = { id: "c1", document_id: "d1", page: 2, char_start: 0, text: "Il conduttore può recedere con preavviso di sei mesi.", document: { name: "contratto.pdf" } };

describe("passaggio di una decisione", () => {
  it("dal testo integrale cita la frase pertinente", () => {
    expect(decisionPassage("preavviso per il recesso", corte)).toEqual({
      passage: "Il recesso del conduttore per gravi motivi richiede un preavviso di sei mesi.", full_text_read: true });
  });
  it("senza testo integrale usa oggetto ed esito e lo dichiara", () => {
    expect(decisionPassage("esclusione", tar)).toEqual({
      passage: "annullamento dell'esclusione dal campionato. Esito: ACCOGLIE", full_text_read: false });
  });
});

describe("risposta con documenti e giurisprudenza", () => {
  it("numera prima i documenti e poi le decisioni, e ogni numero nel testo ha la sua citazione", () => {
    const a = answerWithSources("preavviso recesso conduttore", [passage], [corte, tar], ["Documenti della pratica", "Corte costituzionale"]);
    expect(a.grounded).toBe(true);
    expect(a.citations.map((c) => [c.number, c.kind])).toEqual([[1, "document"], [2, "case_law"], [3, "case_law"]]);
    const nums = splitCitations(a.content).filter((p) => p.type === "cite").map((p) => (p as { n: number }).n);
    expect(nums).toEqual([1, 2, 3]);
    expect(a.content).toContain("Corte cost., sent. n. 10/2025 (03/02/2025)");
    expect(a.content).toContain("TAR Lazio - Roma, sent. n. 5/2026");
    expect(a.content).toMatch(/testo integrale non letto\) \[\[3\]\]/);
  });
  it("con solo la giurisprudenza non cita documenti", () => {
    const a = answerWithSources("recesso", [], [corte], ["Corte costituzionale"]);
    expect(a.citations.every((c) => c.kind === "case_law")).toBe(true);
  });
  it("senza risultati dice dove ha cercato", () => {
    const a = answerWithSources("brevetto", [], [], ["Corte costituzionale"]);
    expect(a.grounded).toBe(false);
    expect(a.content).toContain("Non ho trovato nulla di pertinente in: Corte costituzionale");
  });
  it("senza fonti attive lo dice", () => {
    expect(answerWithSources("x", [], [], []).content).toMatch(/Nessuna fonte attiva/);
  });
});
