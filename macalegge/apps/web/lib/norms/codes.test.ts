import { describe, expect, it } from "vitest";
import { articleKey, articleLabel, cleanArticle, CODE_DEFS, parseCodeJson, parseGdprXhtml } from "./codes";
import { articleHit, codeRefs } from "./fetch";

const cc = CODE_DEFS.find((d) => d.key === "cc")!;
// forma della collezione "Codici" di Normattiva (ridotta): gruppi con il percorso, articoli con tipoNir = allegato
const DOC = { metadati: { urn: "urn:nir:stato:regio.decreto:1942-03-16;262" }, annessi: { elementi: [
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
    expect(articleLabel("90bis2")).toBe("90-bis.2");
    expect(cleanArticle(" Art. 90-bis.2 \n (Ulteriori informazioni). \n 1. Fermo quanto \n")).toBe("1. Fermo quanto");
    expect(cleanArticle(" CODICE CIVILE \n Art. 1. \n (Capacita' giuridica). \n La capacita'... \n")).toBe("La capacita'...");
  });
  it("articolo come fonte citabile", () => {
    expect(articleHit(arts[0])).toMatchObject({ title: "art. 1571 c.c. (Nozione)", full_text_read: true, vigenza: "testo vigente al 20/11/2026" });
  });
  it("codici con gli articoli nel corpo dell'atto (procedura penale, consumo, privacy…)", () => {
    const consumo = CODE_DEFS.find((d) => d.key === "consumo")!;
    const doc = { metadati: { urn: "urn:nir:stato:decreto.legislativo:2005-09-06;206" }, articolato: { elementi: [
      { nomeNir: "articolo", tipoNir: "-1", numNir: "1", testo: "IL PRESIDENTE DELLA REPUBBLICA ..." },
      { numNir: "PARTE III*IL RAPPORTO DI CONSUMO*TITOLO I*DEI CONTRATTI DEL CONSUMATORE IN GENERALE*", elementi: [
        { nomeNir: "articolo", tipoNir: "0", numNir: "33", rubricaNir: "Clausole vessatorie", testo: "Articolo 33 \n Clausole vessatorie \n 1. Nel contratto ... \n" },
        { nomeNir: "articolo", tipoNir: "0", numNir: "2 quinquies", rubricaNir: "Altro", testo: "Art. 2-quinquies \n 1. Testo. \n" },
      ] },
    ] } };
    const arts = parseCodeJson(doc, consumo, null);
    expect(arts.map((a) => [a.id, a.path, a.text, a.url.split("?")[1]])).toEqual([
      ["consumo:33", "Parte III › Titolo I", "1. Nel contratto ...", "urn:nir:stato:decreto.legislativo:2005-09-06;206~art33"],
      ["consumo:2quinquies", "Parte III › Titolo I", "1. Testo.", "urn:nir:stato:decreto.legislativo:2005-09-06;206~art2quinquies"],
    ]);
  });
  it("GDPR dal documento ufficiale: articoli, rubrica, capo e lettere sulla stessa riga", () => {
    const html = `<div id="cpt_II"><p class="oj-ti-section-1">CAPO II</p></div>
      <div class="eli-subdivision" id="art_6"><p class="oj-ti-art">Articolo 6</p><div class="eli-title"><p class="oj-sti-art">Liceità del trattamento</p></div>
      <div><p class="oj-normal">1. Il trattamento è lecito solo se:</p><table><tr><td><p class="oj-normal">a)</p></td>
      <td><p class="oj-normal">l&#39;interessato ha espresso il consenso;</p></td></tr></table></div></div>`;
    expect(parseGdprXhtml(html)).toEqual([{ id: "gdpr:6", code: "gdpr", article: "6", heading: "Liceità del trattamento", path: "Capo II",
      text: "1. Il trattamento è lecito solo se:\na) l'interessato ha espresso il consenso;",
      url: "https://eur-lex.europa.eu/legal-content/IT/TXT/?uri=CELEX:32016R0679#art_6", nir_id: "eu:32016R0679:6",
      vigenza: "testo pubblicato nella Gazzetta ufficiale UE L 119 del 4/5/2016" }]);
  });
  it("riconosce gli articoli dei codici citati, senza confondere le sigle", () => {
    expect(codeRefs("art. 41 Cost. e articolo 3 della Costituzione; art. 2, comma 1, Cost; art. 200 Cost.")).toEqual(["cost:41", "cost:3", "cost:2", "cost:200"]);
    expect(codeRefs("art. 640 c.p., art. 309 c.p.p., art. 183 c.p.c., art. 29 c.p.a., art. 2043 c.c.").sort())
      .toEqual(["cc:2043", "cp:640", "cpa:29", "cpc:183", "cpp:309"]);
    expect(codeRefs("art. 33 cod. consumo, articolo 6 del GDPR, art. 17 reg. UE 2016/679, art. 108 d.lgs. 36/2023, art. 2-quinquies codice privacy").sort())
      .toEqual(["consumo:33", "contratti:108", "gdpr:17", "gdpr:6", "privacy:2quinquies"]);
    expect(codeRefs("la costituzione di parte civile e il codice penale")).toEqual([]);
  });
});
