// Parti pure dei servizi senza citazioni native (GitHub Models, Gemini): verifica delle citazioni e del giudizio.
import { describe, expect, it } from "vitest";
import { geminiText } from "./gemini";
import { aiProvider } from "./index";
import { SCHEMAS, parseJudgement, verifyAnswer } from "./json-provider";
import { AiRefusal } from "./claude";

const sources = [
  { key: "doc:c1", title: "contratto.pdf, p. 2", text: "La parte conduttrice può recedere per gravi motivi. Il preavviso è di almeno sei mesi." },
  { key: "norm:x", title: "art. 27 l. 392/1978", text: "La durata delle locazioni non può essere inferiore a sei anni." },
];

describe("citazioni verificate dal programma", () => {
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

describe("giudizio verificato dal programma", () => {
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
  it("Claude se c'è la chiave, Gemini o GitHub Models se richiesti, altrimenti nessuno", () => {
    expect(aiProvider({ ANTHROPIC_API_KEY: "x", MACALEGGE_AI: "gemini" })).toBe("claude");
    expect(aiProvider({ MACALEGGE_AI: "gemini" })).toBe("gemini");
    expect(aiProvider({ MACALEGGE_AI: "github" })).toBe("github");
    expect(aiProvider({ MACALEGGE_AI: "altro" })).toBeNull();
    expect(aiProvider({})).toBeNull();
  });
});

describe("risposte di Gemini", () => {
  it("unisce le parti di testo e salta il ragionamento", () => {
    expect(geminiText({ candidates: [{ content: { parts: [{ text: "pensiero", thought: true }, { text: '{"parts":' }, { text: "[]}" }] }, finishReason: "STOP" }] }))
      .toBe('{"parts":[]}');
  });
  it("un blocco per sicurezza è un rifiuto, una risposta vuota un errore", () => {
    expect(() => geminiText({ promptFeedback: { blockReason: "SAFETY" } })).toThrow(AiRefusal);
    expect(() => geminiText({ candidates: [{ finishReason: "SAFETY" }] })).toThrow(AiRefusal);
    expect(() => geminiText({ candidates: [] })).toThrow(/senza contenuto/);
  });
});

describe("schemi delle risposte", () => {
  // forma richiesta dalla modalità rigorosa: ogni campo obbligatorio, nessun campo in più
  const strict = (s: any): boolean => s.type !== "object"
    ? (s.type !== "array" || strict(s.items))
    : s.additionalProperties === false && Object.keys(s.properties).every((k) => s.required.includes(k)) && Object.values(s.properties).every(strict);
  it("ogni oggetto ha tutti i campi obbligatori e nessun campo libero", () => {
    for (const { schema } of Object.values(SCHEMAS)) expect(strict(schema)).toBe(true);
  });
  it("gli esiti ammessi sono quelli che il programma sa leggere", () => {
    const outcomes = (SCHEMAS.judge.schema.properties as any).outcome.enum as string[];
    expect(outcomes.map((o) => parseJudgement({ outcome: o, cited_passages: ["P1"] }, "starting", ["c1"]).outcome))
      .toEqual(["met", "not_met", "not_verifiable"]);
  });
});

describe("scelta del servizio: valori scritti a mano nei pannelli", () => {
  it("ignora spazi, a capo e maiuscole", () => {
    expect(aiProvider({ MACALEGGE_AI: " Gemini\n" })).toBe("gemini");
    expect(aiProvider({ MACALEGGE_AI: "GITHUB " })).toBe("github");
    expect(aiProvider({ ANTHROPIC_API_KEY: "  ", MACALEGGE_AI: "gemini" })).toBe("gemini");
  });
});
