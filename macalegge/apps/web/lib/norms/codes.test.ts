import { describe, expect, it } from "vitest";
import { articleKey, articleLabel, cleanArticle, CODE_DEFS, parseCodeJson } from "./codes";
import { articleHit, constitutionRefs } from "./fetch";

const cc = CODE_DEFS.find((d) => d.key === "cc")!;
// forma della collezione "Codici" di Normattiva (ridotta): gruppi con il percorso, articoli con tipoNir = allegato
const DOC = { annessi: { elementi: [
  { numNir: "-*-*LIBRO QUARTO*DELLE OBBLIGAZIONI*TITOLO III*DEI SINGOLI CONTRATTI*CAPO VI*DELLA LOCAZIONE*", elementi: [
    { tipoNir: "2", numNir: "CODICE CIVILE-art. 1571", rubricaNir: "Nozione.", testo: " Art. 1571. \n \n (Nozione). \n \n La locazione e' il contratto col quale una parte si obbliga a far godere all'altra una cosa. \n" },
    { tipoNir: "2", numNir: "CODICE CIVILE-art. 1575", rubricaNir: "Obbligazioni principali del locatore.", testo: " Art. 1575. \n (Obbligazioni principali del locatore). \n Il locatore deve: \n 1) consegnare la cosa; \n ------------- \n AGGIORNAMENTO (12) \n nota" },
  ] },
  { numNir: "-*-*-*-*-*-*CAPO VII*DEL CONTRATTO DI LAVORO*", elementi: [
    { tipoNir: "2", numNir: "CODICE CIVILE-art. 1600 bis", rubricaNir: "Rubrica nuova.", testo: " Art. 1600-bis \n (( (Rubrica nuova). )) \n ((Testo modificato.)) \n" },
    { tipoNir: "2", numNir: "CODICE CIVILE-art. 1601", rubricaNir: null, testo: " Art. 1601. \n ((ARTICOLO ABROGATO DALLA L. 1/2000)) \n" },
    { tipoNir: "1", numNir: "Disposizioni sulla legge in generale-art. 1", rubricaNir: null, testo: " Art. 1. \n Altro allegato. \n" },
  ] },
] } };

describe("codici da Normattiva", () => {
  const arts = parseCodeJson(DOC, cc, "testo vigente al 20/11/2026");
  it("articoli del solo allegato del codice, senza abrogati", () => {
    expect(arts.map((a) => a.id)).toEqual(["cc:1571", "cc:1575", "cc:1600bis"]);
  });
  it("rubrica, percorso, testo pulito, link e id come le letture da Normattiva", () => {
    expect(arts[0]).toEqual({
      id: "cc:1571", code: "cc", article: "1571", heading: "Nozione", path: "Libro quarto › Titolo III › Capo VI",
      text: "La locazione e' il contratto col quale una parte si obbliga a far godere all'altra una cosa.",
      url: "https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:regio.decreto:1942-03-16;262:2~art1571",
      nir_id: "it:urn:nir:stato:regio.decreto:1942-03-16;262:2~art1571", vigenza: "testo vigente al 20/11/2026",
    });
    expect(arts[1].text).toBe("Il locatore deve:\n1) consegnare la cosa;"); // senza note redazionali
    expect(arts[2]).toMatchObject({ heading: "Rubrica nuova", path: "Libro quarto › Titolo III › Capo VII", text: "Testo modificato." });
  });
  it("numeri degli articoli", () => {
    expect(articleKey("CODICE CIVILE-art. 42 bis".split("-art.")[1])).toBe("42bis");
    expect(articleLabel("42bis")).toBe("42-bis");
    expect(cleanArticle(" CODICE CIVILE \n Art. 1. \n (Capacita' giuridica). \n La capacita'... \n")).toBe("La capacita'...");
  });
  it("articolo come fonte citabile", () => {
    expect(articleHit(arts[0])).toMatchObject({ title: "art. 1571 c.c. (Nozione)", full_text_read: true, vigenza: "testo vigente al 20/11/2026" });
  });
  it("riconosce gli articoli della Costituzione citati", () => {
    expect(constitutionRefs("art. 41 Cost. e articolo 3 della Costituzione; art. 2, comma 1, Cost; art. 200 Cost.")).toEqual(["cost:41", "cost:3", "cost:2"]);
    expect(constitutionRefs("art. 41 c.c. e la costituzione di parte civile")).toEqual([]);
  });
});
