import { describe, expect, it } from "vitest";
import { parseGuRss } from "./news";

const XML = `<?xml version="1.0" encoding="UTF-8"?>
<rss xmlns:content="http://purl.org/rss/1.0/modules/content/" version="2.0"><channel>
<title>Gazzetta Ufficiale - Serie Generale - Sommario</title>
<description>Gazzetta Ufficiale - Serie Generale n. 279 del 30-11-2026</description>
<item><title>DECRETO-LEGGE 30 novembre 2026, n.220</title>
<link>http://www.gazzettaufficiale.it/eli/id/2026/11/30/26G00244/SG</link>
<content:encoded>Disposizioni urgenti per garantire la  continuita'  di  interventi
nel settore dei trasporti. (26G00244)</content:encoded>
<pubDate>Mon, 30 Nov 2026 19:34:41 GMT</pubDate></item>
<item><title>REGOLAMENTO 28 settembre 2026, n. 2191</title>
<link>http://www.gazzettaufficiale.it/do/gazzetta/unione_europea/3/pdfPaginato?numPagina=5&amp;tipoSerie=S2</link>
<content:encoded>Regolamento di esecuzione (UE) 2026/2191 &amp; altro</content:encoded></item>
<item><title>Link altrove</title><link>https://esempio.it/truffa</link></item>
<item><title>Senza link</title></item>
</channel></rss>`;

describe("sommario RSS della Gazzetta Ufficiale", () => {
  const f = parseGuRss(XML);
  it("numero della Gazzetta e atti, con spazi ripuliti e senza codice redazionale", () => {
    expect(f.issue).toBe("Serie Generale n. 279 del 30-11-2026");
    expect(f.items[0]).toEqual({
      title: "DECRETO-LEGGE 30 novembre 2026, n.220",
      summary: "Disposizioni urgenti per garantire la continuita' di interventi nel settore dei trasporti.",
      url: "https://www.gazzettaufficiale.it/eli/id/2026/11/30/26G00244/SG",
      date: "2026-11-30",
    });
  });
  it("decodifica le entità e tiene i parametri del link", () => {
    expect(f.items[1].summary).toBe("Regolamento di esecuzione (UE) 2026/2191 & altro");
    expect(f.items[1].url).toBe("https://www.gazzettaufficiale.it/do/gazzetta/unione_europea/3/pdfPaginato?numPagina=5&tipoSerie=S2");
    expect(f.items[1].date).toBeNull();
  });
  it("scarta link verso altri siti e voci senza link", () => {
    expect(f.items).toHaveLength(2);
  });
});
