// Carica il contratto di esempio nella pratica di prova e lo elabora.
// Uso: npm run seed   (dati in apps/web/.data, cancellabili in qualsiasi momento)
import { buildSamplePdf, SAMPLE_NAME } from "../lib/sample";
import { createDocument, listDocuments } from "../lib/store";
import { processDocument } from "../lib/process";

async function main() {
  if (listDocuments("demo").some((d) => d.name === SAMPLE_NAME)) {
    console.log("Il contratto di esempio è già presente.");
    return;
  }
  const bytes = await buildSamplePdf();
  const doc = createDocument({ project_id: "demo", name: SAMPLE_NAME, mime_type: "application/pdf", size_bytes: bytes.length }, bytes);
  await processDocument(doc.id);
  console.log("Caricato ed elaborato:", SAMPLE_NAME);
}

main();
