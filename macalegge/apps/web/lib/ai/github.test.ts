// Parti pure del collegamento con GitHub Models: verifica delle citazioni e lettura del giudizio.
import { describe, expect, it } from "vitest";
import { parseJudgement, verifyAnswer } from "./github";
import { aiProvider } from "./index";

const sources = [
  { key: "doc:c1", title: "contratto.pdf, p. 2", text: "La parte conduttrice può recedere per gravi motivi. Il preavviso è di almeno sei mesi." },
  { key: "norm:x", title: "art. 27 l. 392/1978", text: "La durata delle locazioni non può essere inferiore a sei anni." },
];

describe("citazioni di GitHub Models", () => {
  it("tiene la citazione se la frase è davvero nella fonte, anche con maiuscole e spazi diversi", () => {
    const r = verifyAnswer({ parts: [{ text: "Il preavviso è di sei mesi.", citations: [{ source: "S1", quote: "il preavviso  è di almeno sei mesi" }] }] }, sources);
    expect(r).toEqual({ dropped: 0, parts: [{ text: "Il preavviso è di sei mesi.", cites: [{ key: "doc:c1", cited: "il preavviso  è di almeno sei mesi" }] }] });
  });
  it("scarta frasi inventate, fonti inesistenti e citazioni troppo corte", () => {
    const r = verifyAnswer({ parts: [{ text: "La durata minima è di sei anni.", citations: [
      { source: "S2", quote: "non può essere inferiore a otto anni" },
      { source: "S9", quote: "La durata delle locazioni" },
      { source: "S2", quote: "sei anni" },
    ] }] }, sources);
    expect(r.dropped).toBe(3);
    expect(r.parts[0].cites).toEqual([]);
  });
  it("una risposta malformata non produce nulla", () => {
    expect(verifyAnswer("testo libero", sources)).toEqual({ parts: [], dropped: 0 });
    expect(verifyAnswer({ parts: [{ text: " " }, { text: 3 }] }, sources).parts).toEqual([]);
  });
});

describe("giudizio di GitHub Models", () => {
  const ids = ["c1", "c2"];
  it("traduce l'esito secondo il tipo di posizione e i passaggi P1..Pn negli id", () => {
    expect(parseJudgement({ outcome: "violated", reasoning: "C'è.", cited_passages: ["P2"] }, "not_acceptable", ids))
      .toEqual({ outcome: "detected", reasoning: "C'è.", cite: ["c2"] });
    expect(parseJudgement({ outcome: "satisfied", reasoning: "", cited_passages: ["P1", "P7"] }, "starting", ids).cite).toEqual(["c1"]);
  });
  it("un esito senza passaggi citati diventa non verificabile", () => {
    expect(parseJudgement({ outcome: "satisfied", cited_passages: [] }, "starting", ids).outcome).toBe("not_verifiable");
    expect(parseJudgement({ outcome: "forse" }, "fallback", ids).outcome).toBe("not_verifiable");
  });
});

describe("scelta del servizio", () => {
  it("Claude se c'è la chiave, GitHub Models se richiesto, altrimenti nessuno", () => {
    expect(aiProvider({ ANTHROPIC_API_KEY: "x", MACALEGGE_AI: "github" })).toBe("claude");
    expect(aiProvider({ MACALEGGE_AI: "github" })).toBe("github");
    expect(aiProvider({})).toBeNull();
  });
});
