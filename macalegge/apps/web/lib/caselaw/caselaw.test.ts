import { describe, expect, it } from "vitest";
import { citeLabel, countByGroup, latestDecisions, openCaseLaw, searchDecisions, upsertDecisions } from "./db";
import { decodeEntities, decodeText, mapCorte, mapOpenGA, parseConiListing, splitProvNumber, titleCase } from "./sources";

describe("lettori delle fonti", () => {
  it("Corte costituzionale: numero, tipo, data, link ufficiale, testo ripulito", () => {
    const d = mapCorte({
      numero_pronuncia: 1, anno_pronuncia: 2025, tipologia_pronuncia: "S", data_deposito: "03/01/2025",
      epigrafe: "ha pronunciato la seguente&#13;SENTENZA", testo: "1.- Con ordinanza…", dispositivo: "dichiara", ecli: "ECLI:IT:COST:2025:1",
    });
    expect(d).toMatchObject({ id: "corte_costituzionale:2025:1", decision_type: "sentenza", published_on: "2025-01-03",
      source_url: "https://www.cortecostituzionale.it/scheda-pronuncia/2025/1" });
    expect(d.subject).toBe("ha pronunciato la seguente\nSENTENZA");
    expect(mapCorte({ numero_pronuncia: 7, anno_pronuncia: 2024, tipologia_pronuncia: "O" }).decision_type).toBe("ordinanza");
  });

  it("OpenGA: numeri di provvedimento e ricorso, sede leggibile, solo metadati", () => {
    expect(splitProvNumber(202600162)).toEqual({ number: "162", year: 2026 });
    expect(splitProvNumber("12")).toBeNull();
    const d = mapOpenGA({ TIPO_PROVVEDIMENTO: "SENTENZA", NOME_SEDE: "TAR TOSCANA - FIRENZE", NOME_SEZIONE: "SEZIONE TERZA",
      NUMERO_PROVVEDIMENTO: 202600162, NUMERO_RICORSO: 202500382, DATA_PUBBLICAZIONE: "2026-01-23",
      ESITO_PROVVEDIMENTO: "NOMINA COMMISSARIO AD ACTA", OGGETTO_RICORSO: "ESECUZIONE DEL GIUDICATO", TIPO_RICORSO: "IN OTTEMPERANZA" }, "tar-toscana-sentenze")!;
    expect(d).toMatchObject({ court: "tar", seat: "TAR Toscana - Firenze", section: "Sezione Terza", number: "162", year: 2026, appeal_number: "382/2025", full_text: null });
    expect(citeLabel(d)).toBe("TAR Toscana - Firenze, Sezione Terza, sent. n. 162/2026");
    expect(mapOpenGA({ NUMERO_PROVVEDIMENTO: 202600001 }, "cds-sentenze")!.court).toBe("consiglio_di_stato");
    expect(mapOpenGA({ NUMERO_PROVVEDIMENTO: 202600001 }, "cga-sicilia-sentenze")!.court).toBe("cgars");
  });

  it("CONI: data, numero, R.G. e parti dal nome del file; salta gli atti senza numero", () => {
    const html = `
      <a href="/images/collegiodigaranzia/Decisione_n._1-2026_-_Ric._65-2025.pdf" target="_blank">7&nbsp;gennaio 2026 (decisione n. 1-2026) - R.G. n. 65/2025&nbsp;</a>
      <a href="/images/collegiodigaranzia/Decisione_n._14-2026_-_Ric._25-2023_-_ASD_Gallico_Catona-FIGC.pdf">21 aprile 2026 (decisione n. 14-2026) - R.G. n. 25/2023</a>
      <a href="/images/collegiodigaranzia/dispositivo_rigetto_istanza_cautelare_-_Ric._60-2026.pdf">22 settembre 2026 (dispositivo rigetto istanza cautelare) - R.G. n. 60/2026</a>`;
    const rows = parseConiListing(html, 2026);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ number: "1", year: 2026, published_on: "2026-01-07", appeal_number: "65/2025",
      source_url: "https://www.coni.it/images/collegiodigaranzia/Decisione_n._1-2026_-_Ric._65-2025.pdf" });
    expect(rows[1].subject).toBe("ASD Gallico Catona-FIGC");
    expect(citeLabel(rows[1])).toBe("Coll. Garanzia Sport, dec. n. 14/2026");
  });

  it("decodifica sia UTF-8 sia Windows-1252 (i file della Corte)", () => {
    expect(decodeText(new TextEncoder().encode("già VIGANÒ"))).toBe("già VIGANÒ");
    expect(decodeText(Uint8Array.from([0x67, 0x69, 0xe0, 0x20, 0x56, 0x49, 0x47, 0x41, 0x4e, 0xd2]))).toBe("già VIGANÒ");
    expect(decodeText(new TextEncoder().encode("\uFEFF{}"))).toBe("{}");
  });

  it("entità HTML e maiuscole", () => {
    expect(decodeEntities("a&nbsp;b &amp; c&#13;d &#x41;")).toBe("a b & c\nd A");
    expect(titleCase("CONSIGLIO DI STATO")).toBe("Consiglio di Stato");
    expect(titleCase("ASD LE 3P ARZANO")).toBe("ASD Le 3p Arzano");
  });
});

describe("indice", () => {
  const conn = openCaseLaw(":memory:");
  upsertDecisions([
    mapCorte({ numero_pronuncia: 10, anno_pronuncia: 2025, testo: "La disciplina del recesso del conduttore nelle locazioni commerciali." }),
    mapCorte({ numero_pronuncia: 11, anno_pronuncia: 2025, testo: "Sul regime delle accise sui carburanti." }),
    mapOpenGA({ NUMERO_PROVVEDIMENTO: 202600005, NOME_SEDE: "TAR LAZIO - ROMA", OGGETTO_RICORSO: "annullamento del provvedimento di esclusione dal campionato" }, "tar-lazio-sentenze")!,
  ], conn);

  it("trova per radice e filtra per corte", () => {
    const r = searchDecisions("recedere il conduttore", ["corte_costituzionale"], 5, conn);
    expect(r.map((d) => d.number)).toEqual(["10"]);
    expect(searchDecisions("esclusione campionato", ["corte_costituzionale"], 5, conn)).toEqual([]);
    expect(searchDecisions("esclusione campionato", ["tar"], 5, conn)[0].seat).toBe("TAR Lazio - Roma");
  });

  it("reimportare la stessa decisione non crea doppioni", () => {
    upsertDecisions([mapCorte({ numero_pronuncia: 10, anno_pronuncia: 2025, testo: "testo aggiornato sul recesso" })], conn);
    expect(searchDecisions("recesso", ["corte_costituzionale"], 5, conn)).toHaveLength(1);
    expect(countByGroup(conn)).toEqual({ corte_costituzionale: 2, giustizia_amministrativa: 1, giustizia_sportiva: 0 });
  });

  it("ignora caratteri della sintassi di ricerca nella domanda", () => {
    expect(() => searchDecisions('recesso" OR NOT (*', ["corte_costituzionale"], 5, conn)).not.toThrow();
  });

  it("ultime decisioni: le più recenti prima, solo le corti chieste e con data", () => {
    const tar = (n: number, d: string | null) => ({ ...mapOpenGA({ NUMERO_PROVVEDIMENTO: 202600000 + n, NOME_SEDE: "TAR LAZIO - ROMA" }, "tar")!, published_on: d });
    upsertDecisions([tar(20, "2026-03-01"), tar(21, "2026-11-20"), tar(22, null)], conn);
    expect(latestDecisions(["tar"], 10, conn).map((d) => d.number)).toEqual(["21", "20"]);
    expect(latestDecisions(["tar"], 1, conn)).toHaveLength(1);
    expect(latestDecisions([], 10, conn)).toEqual([]);
  });
});
