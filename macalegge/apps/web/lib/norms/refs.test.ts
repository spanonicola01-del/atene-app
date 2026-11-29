import { describe, expect, it } from "vitest";
import { eurlexUrl, normattivaUrn, parseReferences } from "./refs";

const it_ = (text: string) => parseReferences(text).map((r) => r.label);

describe("riferimenti alle leggi italiane", () => {
  it("legge con articolo, nelle forme più comuni", () => {
    expect(it_("si applica l'art. 27 l. 392/1978?")).toEqual(["art. 27 l. 392/1978"]);
    expect(it_("articolo 27 della legge n. 392 del 1978")).toEqual(["art. 27 l. 392/1978"]);
    expect(it_("la legge 392/78")).toEqual(["l. 392/1978"]);
  });
  it("decreti legislativi, decreti-legge, d.p.r.", () => {
    expect(it_("il d.lgs. 196/2003 e il D.Lgs 81/2015")).toEqual(["d.lgs. 196/2003", "d.lgs. 81/2015"]);
    expect(it_("art. 103 d.l. 18/2020")).toEqual(["art. 103 d.l. 18/2020"]);
    expect(it_("d.p.r. 445/2000")).toEqual(["d.p.r. 445/2000"]);
    expect(it_("decreto legislativo n. 82 del 2005")).toEqual(["d.lgs. 82/2005"]);
  });
  it("articoli dei codici", () => {
    expect(it_("art. 1571 c.c.")).toEqual(["art. 1571 c.c."]);
    expect(it_("articolo 2043 cod. civ.")).toEqual(["art. 2043 c.c."]);
    expect(it_("art. 183 c.p.c. e art. 640 c.p.")).toEqual(["art. 183 c.p.c.", "art. 640 c.p."]);
    expect(it_("art. 2-bis c.c.")).toEqual(["art. 2bis c.c."]);
    expect(parseReferences("art. 1571 c.c.")[0]).toMatchObject({ date: "1942-03-16", annex: "2" });
  });
  it("ignora numeri che non sono riferimenti", () => {
    expect(it_("il canone è di 1200 euro al mese dal 2024")).toEqual([]);
    expect(it_("legge 5/3021")).toEqual([]);
  });
});

describe("riferimenti all'Unione europea", () => {
  it("regolamenti e direttive, vecchio e nuovo stile", () => {
    expect(parseReferences("regolamento (UE) 2016/679").map((r) => r.system === "eu" && r.celex)).toEqual(["32016R0679"]);
    expect(parseReferences("direttiva 2019/1937").map((r) => r.system === "eu" && r.celex)).toEqual(["32019L1937"]);
    expect(parseReferences("direttiva 95/46/CE").map((r) => r.system === "eu" && r.celex)).toEqual(["31995L0046"]);
    expect(parseReferences("reg. CE n. 1215/2012").map((r) => r.system === "eu" && r.celex)).toEqual(["32012R1215"]);
  });
  it("GDPR con articolo, senza doppioni", () => {
    expect(it_("art. 17 GDPR")).toEqual(["art. 17 GDPR (regolamento 2016/679)"]);
    expect(parseReferences("regolamento (UE) 2016/679 (GDPR)")).toHaveLength(1);
  });
});

describe("link ufficiali", () => {
  it("URN Normattiva per atto, articolo e codice civile", () => {
    expect(normattivaUrn("LEGGE", "1978-07-27", 392, "27")).toBe("https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:legge:1978-07-27;392~art27");
    expect(normattivaUrn("REGIO DECRETO", "1942-03-16", 262, "1571", "2")).toBe("https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:regio.decreto:1942-03-16;262:2~art1571");
    expect(normattivaUrn("DECRETO LEGISLATIVO", "2005-03-07", 82, null)).toBe("https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:decreto.legislativo:2005-03-07;82");
  });
  it("EUR-Lex per CELEX", () => {
    expect(eurlexUrl("32016R0679")).toBe("https://eur-lex.europa.eu/legal-content/IT/TXT/?uri=CELEX:32016R0679");
  });
});
