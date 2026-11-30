// Carica il contratto e il playbook di esempio (inventati) nella prima pratica; se non ce n'è nessuna, la crea.
// Uso: npm run seed. Senza DATABASE_URL i dati vanno nel file di prova (apps/web/.data, cancellabile);
// con un database locale serve anche MACALEGGE_LOCAL_USER (utente di prova già nello studio).
import { buildSamplePdf, SAMPLE_NAME } from "../lib/sample";
import { createDocument, createProject, listDocuments, listProjects } from "../lib/store";
import { processDocument } from "../lib/process";
import { createPlaybook, listPlaybooks } from "../lib/review-store";
import { SAMPLE_PLAYBOOK } from "../lib/sample-playbook";

async function main() {
  if (!(await listPlaybooks()).some((p) => p.name === SAMPLE_PLAYBOOK.name)) {
    await createPlaybook(SAMPLE_PLAYBOOK);
    console.log("Creato il playbook di esempio:", SAMPLE_PLAYBOOK.name);
  }
  const projectId = (await listProjects())[0]?.id
    ?? (await createProject({ name: "Pratica di prova", practice_area: "Locazioni", shared: true })).id;
  if ((await listDocuments(projectId)).some((d) => d.name === SAMPLE_NAME)) {
    console.log("Il contratto di esempio è già presente.");
    return;
  }
  const bytes = await buildSamplePdf();
  const doc = await createDocument({ project_id: projectId, name: SAMPLE_NAME, mime_type: "application/pdf", size_bytes: bytes.length }, bytes);
  await processDocument(doc.id);
  console.log("Caricato ed elaborato:", SAMPLE_NAME);
}

main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
