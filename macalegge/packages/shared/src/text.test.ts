import { describe, expect, it } from "vitest";
import { bestSentence, chunkPages, normalize, rankChunks, sentences, stem, terms } from "./text";

describe("chunkPages", () => {
  it("tiene pagina e offset esatti nel testo della pagina", () => {
    const text = "Art. 1 Oggetto\nIl locatore concede in locazione l'immobile.\n\nArt. 2 Durata\nLa durata è di sei anni.";
    const chunks = chunkPages([{ page: 3, text }]);
    expect(chunks.length).toBeGreaterThan(0);
    for (const c of chunks) {
      expect(c.page).toBe(3);
      expect(text.slice(c.start, c.end)).toBe(c.text);
    }
  });
  it("spezza i paragrafi troppo lunghi senza perdere testo", () => {
    const long = Array.from({ length: 60 }, (_, i) => `Frase numero ${i} sul canone di locazione.`).join(" ");
    const chunks = chunkPages([{ page: 1, text: long }]);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((c) => c.text.length <= 900)).toBe(true);
    expect(chunks.map((c) => c.text).join(" ").replace(/\s+/g, " ")).toBe(long);
    for (const c of chunks) expect(long.slice(c.start, c.end)).toBe(c.text);
  });
  it("numera i passaggi in ordine tra pagine diverse", () => {
    const chunks = chunkPages([{ page: 1, text: "Primo." }, { page: 2, text: "Secondo." }]);
    expect(chunks.map((c) => [c.ordinal, c.page])).toEqual([[0, 1], [1, 2]]);
  });
  it("ignora le pagine vuote", () => {
    expect(chunkPages([{ page: 1, text: "   \n\n  " }])).toEqual([]);
  });
});

describe("ricerca", () => {
  it("toglie accenti e maiuscole", () => {
    expect(normalize("Perché È Così")).toBe("perche e cosi");
  });
  it("scarta le parole vuote", () => {
    expect(terms("il recesso del conduttore")).toEqual(["recess", "conduttor"]);
  });
  it("trova il passaggio sul recesso e non quello sul canone", () => {
    const items = [
      { id: "a", text: "Il canone annuo è di 12.000 euro da pagare in rate mensili." },
      { id: "b", text: "Il conduttore può recedere con preavviso di sei mesi per gravi motivi. Il recesso va comunicato per raccomandata." },
    ];
    const r = rankChunks("posso fare recesso dal contratto con preavviso?", items);
    expect(r[0].item.id).toBe("b");
    expect(r.find((x) => x.item.id === "a")).toBeUndefined();
  });
  it("non restituisce nulla se nessun termine coincide", () => {
    expect(rankChunks("brevetto europeo", [{ text: "Il canone annuo è di 12.000 euro." }])).toEqual([]);
  });
  it("sceglie la frase più pertinente con i suoi offset", () => {
    const text = "La durata è di sei anni. Il recesso del conduttore richiede un preavviso di sei mesi. Le spese sono a carico del conduttore.";
    const s = bestSentence("preavviso per il recesso", text);
    expect(s.text).toBe("Il recesso del conduttore richiede un preavviso di sei mesi.");
    expect(text.slice(s.start, s.end)).toBe(s.text);
  });
  it("non spezza dopo 'Art.' e separa il titolo dell'articolo", () => {
    const text = "Art. 4 - Recesso\nLa parte conduttrice può recedere per gravi motivi,\ncon preavviso di almeno sei mesi.\nLa parte locatrice può recedere con trenta giorni.";
    const s = bestSentence("preavviso del conduttore per recedere", text);
    expect(s.text).toBe("La parte conduttrice può recedere per gravi motivi,\ncon preavviso di almeno sei mesi.");
  });
  it("tiene insieme riferimenti come 'art. 1571 c.c.' e 'n. 12'", () => {
    const text = "Si applica l'art. 1571 c.c. come chiarito da Cass. n. 12 del 2024. Seconda frase qui.";
    const spans = sentences(text).map((s) => text.slice(s.start, s.end));
    expect(spans[0]).toBe("Si applica l'art. 1571 c.c. come chiarito da Cass. n. 12 del 2024.");
  });
  it("se la frase migliore è un titolo, cita anche la frase che segue", () => {
    const text = "Art. 5 - Deposito cauzionale\nA garanzia degli obblighi la parte conduttrice versa tre mensilità.\nArt. 6 - Manutenzione";
    const s = bestSentence("deposito cauzionale", text);
    expect(s.text).toBe("Art. 5 - Deposito cauzionale\nA garanzia degli obblighi la parte conduttrice versa tre mensilità.");
    expect(text.slice(s.start, s.end)).toBe(s.text);
  });
  it("con minCoverage scarta i passaggi che hanno in comune solo parole generiche", () => {
    const items = [
      { id: "a", text: "L'immobile è consegnato in buono stato." },
      { id: "b", text: "La sublocazione dell'immobile è vietata." },
      { id: "c", text: "Il canone è pagato ogni mese." },
    ];
    expect(rankChunks("assicurazione dell'immobile", items).length).toBe(2);
    expect(rankChunks("assicurazione dell'immobile", items, 5, 0.5)).toEqual([]);
    expect(rankChunks("sublocazione dell'immobile", items, 5, 0.5).map((r) => r.item.id)).toEqual(["b"]);
  });
  it("riduce alla stessa radice le parole della stessa famiglia", () => {
    expect(stem("aggiornamento")).toBe(stem("aggiornato"));
    expect(stem("locazione")).toBe(stem("locazioni"));
    expect(stem("recesso")).toBe("recess");
    expect(stem("canone")).toBe(stem("canoni"));
    expect(stem("2024")).toBe("2024");
  });
});
