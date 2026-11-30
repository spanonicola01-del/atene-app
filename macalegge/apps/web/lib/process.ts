// Elaborazione di un documento caricato: testo per pagina -> passaggi citabili.
// In produzione gira nel job `document.process` (Inngest); qui viene chiamata dopo l'upload.
import { chunkPages, type PageText } from "@macalegge/shared";
import { serviceRepo, type Repo } from "./db";

export const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export const ACCEPTED = {
  "application/pdf": "PDF",
  "text/plain": "TXT",
  [DOCX]: "Word",
} as const;
export const MAX_BYTES = 50 * 1024 * 1024;
export const MAX_PAGES = 200;

export async function extractPages(bytes: Buffer, mime: string): Promise<PageText[]> {
  if (mime === "text/plain") {
    // Testo semplice: le pagine sono separate dal carattere di avanzamento pagina, se c'è.
    return bytes.toString("utf8").split("\f").map((text, i) => ({ page: i + 1, text }));
  }
  if (mime === DOCX) {
    // Word non ha pagine fisse: tutto il testo come una pagina, paragrafi separati da righe vuote
    const { importDocx, htmlToText } = await import("./docx");
    return [{ page: 1, text: htmlToText(await importDocx(bytes)) }];
  }
  if (mime === "application/pdf") {
    const { getDocumentProxy, extractText } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    const { text } = await extractText(pdf, { mergePages: false });
    return (text as string[]).map((t, i) => ({ page: i + 1, text: t }));
  }
  throw new Error("Formato non supportato");
}

/** Lavoro in background, con il ruolo di servizio: chi lo avvia ha già creato il documento passando dalle regole di accesso. */
export async function processDocument(id: string, db?: Repo): Promise<void> {
  const r = db ?? (await serviceRepo());
  const doc = await r.getDocument(id);
  if (!doc) return;
  await r.setDocumentStatus(id, "processing");
  try {
    const pages = await extractPages(await r.readDocumentBytes(doc), doc.mime_type);
    if (pages.length > MAX_PAGES) throw new Error(`Il documento ha ${pages.length} pagine: il limite è ${MAX_PAGES}.`);
    if (!pages.some((p) => p.text.trim())) {
      // Probabile scansione: l'OCR arriva con il job vero (lettura PDF di Claude).
      throw new Error("Nessun testo leggibile: sembra una scansione. Il riconoscimento del testo non è ancora disponibile.");
    }
    const chunks = chunkPages(pages).map((c) => ({ ordinal: c.ordinal, page: c.page, char_start: c.start, char_end: c.end, text: c.text }));
    await r.saveExtraction(id, pages, chunks);
    await r.setDocumentStatus(id, "ready", { page_count: pages.length, error: null });
  } catch (e) {
    await r.setDocumentStatus(id, "failed", { error: e instanceof Error ? e.message : "Elaborazione non riuscita" });
  }
}
