// Carica il contratto e il playbook di esempio nella pratica di prova.
// Uso: npm run seed   (dati in apps/web/.data, cancellabili in qualsiasi momento)
import { buildSamplePdf, SAMPLE_NAME } from "../lib/sample";
import { createDocument, listDocuments } from "../lib/store";
import { processDocument } from "../lib/process";
import { createPlaybook, listPlaybooks } from "../lib/review-store";
import { SAMPLE_PLAYBOOK } from "../lib/sample-playbook";

async function main() {
  if (!listPlaybooks().some((p) => p.name === SAMPLE_PLAYBOOK.name)) {
    createPlaybook(SAMPLE_PLAYBOOK);
    console.log("Creato il playbook di esempio:", SAMPLE_PLAYBOOK.name);
  }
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
