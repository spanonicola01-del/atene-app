import { describe, expect, it } from "vitest";
import { answerWithSources, decisionPassage, splitCitations } from "../answer";
import { mapCorte, mapMassime, mapOpenGA } from "./sources";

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

describe("massime e norme", () => {
  it("legge le massime ufficiali per pronuncia, saltando quelle vuote", () => {
    const m = mapMassime([{ numero_pronuncia: 10, anno_pronuncia: 2025, massime: [
      { numero: 46620, titolo: "Locazione - Recesso", testo: "Il recesso per gravi motivi&#13;richiede..." }, { numero: 1, titolo: "x", testo: " " }] }]);
    expect(m.get("corte_costituzionale:2025:10")).toEqual([{ number: "46620", title: "Locazione - Recesso", text: "Il recesso per gravi motivi richiede..." }]);
  });
  it("cita la massima pertinente invece del testo, e lo dice", () => {
    const d = { ...corte, headnotes: [
      { number: "1", title: "Tributi - Accise", text: "Sulle accise." },
      { number: "2", title: "Locazione - Recesso del conduttore", text: "Il conduttore può recedere per gravi motivi con preavviso di sei mesi." }] };
    expect(decisionPassage("recesso del conduttore", d)).toEqual({ passage: "Il conduttore può recedere per gravi motivi con preavviso di sei mesi.", full_text_read: true, headnote: "2" });
    const a = answerWithSources("recesso del conduttore", [], [d], ["Corte costituzionale"]);
    expect(a.content).toContain("Corte cost., sent. n. 10/2025, massima n. 2");
  });
  it("numera documenti, poi norme, poi decisioni; il titolo di un atto è dichiarato come tale", () => {
    const norms = [
      { id: "it:x", title: "art. 27 l. 392/1978 (Durata della locazione)", url: "https://www.normattiva.it/uri-res/N2Ls?x", passage: "La durata non può essere inferiore a sei anni.", vigenza: "in vigore dal 21/06/2011", full_text_read: true },
      { id: "eu:32016R0679", title: "Regolamento (UE) 2016/679", url: "https://eur-lex.europa.eu/x", passage: "Regolamento (UE) 2016/679 ...", vigenza: null, full_text_read: false },
    ];
    const a = answerWithSources("recesso conduttore", [passage], [corte], ["Documenti della pratica", "Leggi e regolamenti", "Corte costituzionale"], norms);
    expect(a.citations.map((c) => [c.number, c.kind])).toEqual([[1, "document"], [2, "norm"], [3, "norm"], [4, "case_law"]]);
    expect(a.content).toContain("art. 27 l. 392/1978 (Durata della locazione) (in vigore dal 21/06/2011)");
    expect(a.content).toMatch(/\(titolo dell'atto, testo non letto\) \[\[3\]\]/);
  });
  it("una massima lunga si cita dall'inizio, tagliata a fine parola", () => {
    const long = "Il principio è questo. " + "parola ".repeat(200);
    const p = decisionPassage("principio", { ...corte, headnotes: [{ number: "9", title: "Principio", text: long }] });
    expect(p.passage.startsWith("Il principio è questo.")).toBe(true);
    expect(p.passage.endsWith("parola…")).toBe(true);
    expect(p.passage.length).toBeLessThanOrEqual(601);
  });
});
