// Fetta verticale senza browser: PDF -> elaborazione -> domanda -> citazione -> evidenziazione.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

process.env.MACALEGGE_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "macalegge-test-"));

const store = await import("./store");
const { processDocument, extractPages } = await import("./process");
const { altalexSearchUrl, answerFromDocuments, cassazioneSearchUrl, splitCitations } = await import("./answer");
const { buildSamplePdf, SAMPLE_NAME } = await import("./sample");

let docId = "";

beforeAll(async () => {
  const bytes = await buildSamplePdf();
  const doc = await store.createDocument({ project_id: "demo", name: SAMPLE_NAME, mime_type: "application/pdf", size_bytes: bytes.length }, bytes);
  docId = doc.id;
  await processDocument(doc.id);
});

describe("elaborazione", () => {
  it("estrae il testo pagina per pagina", async () => {
    const pages = await extractPages(await buildSamplePdf(), "application/pdf");
    expect(pages).toHaveLength(2);
    expect(pages[1].text).toContain("Recesso");
  });
  it("porta il documento a 'pronto' con i passaggi salvati", async () => {
    const d = (await store.getDocument(docId))!;
    expect(d.status).toBe("ready");
    expect(d.page_count).toBe(2);
    expect((await store.getProjectChunks("demo")).length).toBeGreaterThan(0);
  });
  it("segna come non riuscito un PDF senza testo", async () => {
    const { PDFDocument } = await import("pdf-lib");
    const empty = await PDFDocument.create();
    empty.addPage();
    const bytes = Buffer.from(await empty.save());
    const d = await store.createDocument({ project_id: "demo", name: "scansione.pdf", mime_type: "application/pdf", size_bytes: bytes.length }, bytes);
    await processDocument(d.id);
    expect((await store.getDocument(d.id))!.status).toBe("failed");
    expect((await store.getDocument(d.id))!.error).toMatch(/scansione/);
  });
});

describe("risposta con citazioni", () => {
  it("cita il passaggio giusto e l'offset evidenzia esattamente quel testo", async () => {
    const a = answerFromDocuments("Con quale preavviso può recedere il conduttore?", await store.getProjectChunks("demo"));
    expect(a.grounded).toBe(true);
    const first = a.citations.find((c) => c.number === 1)! as import("./store").Citation;
    expect(first.kind).toBe("document");
    expect(first.page).toBe(2);
    expect(first.passage).toMatch(/preavviso di almeno sei mesi/);
    const pageText = (await store.getPages(first.document_id)).find((p) => p.page === first.page)!.text;
    expect(pageText.slice(first.start, first.end)).toBe(first.passage);
  });
  it("ogni citazione usata compare nel testo e ogni segnaposto ha la sua citazione", async () => {
    const a = answerFromDocuments("canone annuo e aggiornamento", await store.getProjectChunks("demo"));
    const nums = splitCitations(a.content).filter((p) => p.type === "cite").map((p) => (p as { n: number }).n);
    expect(nums.length).toBeGreaterThan(0);
    for (const n of nums) expect(a.citations.some((c) => c.number === n && c.used)).toBe(true);
    for (const c of a.citations.filter((c) => c.used)) expect(nums).toContain(c.number);
  });
  it("dice chiaramente quando non trova nulla, senza citazioni", async () => {
    const a = answerFromDocuments("brevetto europeo unitario", await store.getProjectChunks("demo"));
    expect(a.grounded).toBe(false);
    expect(a.citations).toEqual([]);
    expect(a.content).toMatch(/Non ho trovato/);
  });
});

describe("splitCitations", () => {
  it("separa testo e citazioni", async () => {
    expect(splitCitations("A [[1]] b [[2]].")).toEqual([
      { type: "text", text: "A " }, { type: "cite", n: 1 }, { type: "text", text: " b " }, { type: "cite", n: 2 }, { type: "text", text: "." },
    ]);
  });
});

describe("altalexSearchUrl", () => {
  it("codifica la domanda, toglie spazi e a capo e la accorcia", () => {
    expect(altalexSearchUrl("  recesso   del\nconduttore & preavviso ")).toBe("https://www.altalex.com/cerca?query=recesso%20del%20conduttore%20%26%20preavviso");
    expect(decodeURIComponent(altalexSearchUrl("a".repeat(500))!.split("query=")[1])).toHaveLength(200);
    expect(altalexSearchUrl("   ")).toBeNull();
  });
});

describe("cassazioneSearchUrl", () => {
  it("apre SentenzeWeb con le parole della domanda", () => {
    expect(cassazioneSearchUrl("recesso  conduttore")).toBe("https://www.italgiure.giustizia.it/sncass/sncass.php?q=recesso%20conduttore&tipo=massime");
    expect(cassazioneSearchUrl("")).toBeNull();
  });
});
