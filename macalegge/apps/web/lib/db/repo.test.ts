// Stesso comportamento sui due livelli dati. Senza DATABASE_URL gira sul file JSON di prova;
// con `npm run test:pg` (scripts/with-db.sh) gira su Postgres con le regole di accesso, più le prove con un estraneo.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

process.env.MACALEGGE_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "macalegge-repo-"));
const PG = !!process.env.DATABASE_URL;

const store = await import("../store");
const ds = await import("../draft-store");
const rs = await import("../review-store");
const { processDocument } = await import("../process");
const { repo, serviceRepo } = await import("./index");
const { buildSamplePdf, SAMPLE_NAME } = await import("../sample");
const { SAMPLE_PLAYBOOK } = await import("../sample-playbook");
const { extractiveJudge } = await import("../review");

let projectId = "";
let docId = "";
beforeAll(async () => {
  projectId = (await store.createProject({ name: "Pratica del test", practice_area: null, shared: true })).id;
  const bytes = await buildSamplePdf();
  docId = (await store.createDocument({ project_id: projectId, name: SAMPLE_NAME, mime_type: "application/pdf", size_bytes: bytes.length }, bytes)).id;
  await processDocument(docId);
});

describe(`livello dati (${PG ? "Postgres" : "file JSON"})`, () => {
  it("usa il livello giusto", async () => {
    expect((await repo()).kind).toBe(PG ? "pg" : "json");
  });

  it("pratiche e documenti: caricamento, elaborazione in background, pagine e passaggi", async () => {
    expect((await store.listProjects()).some((p) => p.id === projectId)).toBe(true);
    const d = (await store.getDocument(docId))!;
    expect(d.status).toBe("ready");
    expect(d.page_count).toBe(2);
    expect((await store.readDocumentBytes(d)).subarray(0, 5).toString()).toBe("%PDF-");
    expect((await store.getPages(docId)).map((p) => p.page)).toEqual([1, 2]);
    const chunks = await store.getProjectChunks(projectId);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((c) => c.document.id === docId)).toBe(true);
    expect(chunks.map((c) => c.ordinal)).toEqual([...chunks.map((c) => c.ordinal)].sort((a, b) => a - b));
    expect(await store.getProjectChunks(projectId, ["00000000-0000-4000-8000-000000000000"])).toEqual([]);
  });

  it("identificativi non validi: nessun errore, solo 'non trovato'", async () => {
    expect(await store.getDocument("../../etc/passwd")).toBeNull();
    expect(await store.getChat("x")).toBeNull();
    expect(await ds.getDraft("x")).toBeNull();
  });

  it("chat: domanda e risposta con citazioni, titolo, doppio invio", async () => {
    const chat = await store.createChat(projectId);
    await store.addMessage({ chat_id: chat.id, role: "user", content: "Con quale preavviso si recede?", status: "done", grounded: true, steps: [], citations: [], idempotency_key: "k1" });
    const cit = { number: 1, used: true, kind: "document" as const, document_id: docId, chunk_id: "c", title: "t", page: 2, start: 0, end: 5, passage: "testo" };
    await store.addMessage({ chat_id: chat.id, role: "assistant", content: "Sei mesi [[1]]", status: "done", grounded: true, steps: ["Cercato in: documenti"], citations: [cit], idempotency_key: null });
    const msgs = await store.listMessages(chat.id);
    expect(msgs.map((m) => m.role)).toEqual(["user", "assistant"]);
    expect(msgs[1].citations).toEqual([cit]);
    expect(msgs[1].steps).toEqual(["Cercato in: documenti"]);
    expect((await store.getChat(chat.id))!.title).toBe("Con quale preavviso si recede?");
    expect((await store.findByIdempotency(chat.id, "k1"))!.id).toBe(msgs[0].id);
    expect((await store.listChats(projectId))[0].id).toBe(chat.id);
  });

  it("playbook: salvataggio con controllo delle modifiche concorrenti", async () => {
    const pb = await rs.createPlaybook(SAMPLE_PLAYBOOK);
    const ok = await rs.savePlaybook(pb.id, { ...SAMPLE_PLAYBOOK, name: "Rinominato" }, pb.updated_at);
    expect(ok.ok).toBe(true);
    const stale = await rs.savePlaybook(pb.id, { ...SAMPLE_PLAYBOOK, name: "Vecchio" }, pb.updated_at);
    expect(stale).toMatchObject({ ok: false, reason: "conflict" });
    expect((await rs.getPlaybook(pb.id))!.name).toBe("Rinominato");
    expect((await rs.getPlaybook(pb.id))!.topics).toEqual(SAMPLE_PLAYBOOK.topics);
  });

  it("Review: creata dalla persona, eseguita in background, esiti leggibili", async () => {
    const pb = await rs.createPlaybook(SAMPLE_PLAYBOOK);
    const run = await rs.createRun(projectId, pb, [docId], extractiveJudge);
    expect(run.status).toBe("pending");
    await rs.executeRun(run.id, extractiveJudge);
    const done = (await rs.getRun(run.id))!;
    expect(done.status).toBe("done");
    expect(done.results).toHaveLength(SAMPLE_PLAYBOOK.topics.length);
    expect(done.document_ids).toEqual([docId]);
    expect(done.finished_at).not.toBeNull();
    expect((await rs.listRuns(projectId))[0].id).toBe(run.id);
  });

  it("bozze: blocco, versioni, conflitto, potatura, pubblicazione", async () => {
    const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222";
    const d = await ds.createDraft(projectId, "Diffida", "<p>Il termine è di quindici giorni.</p>");
    expect((await ds.acquireLock(d.id, A)).ok).toBe(true);
    expect(await ds.acquireLock(d.id, B)).toEqual({ ok: false, reason: "locked" });
    // rinnovare il blocco non cambia la data dell'ultima modifica
    const before = (await ds.getDraft(d.id))!.updated_at;
    await ds.acquireLock(d.id, A);
    expect((await ds.getDraft(d.id))!.updated_at).toBe(before);
    let base = 1;
    for (let i = 2; i <= 25; i++) {
      const r = await ds.saveDraft(d.id, A, `<p>versione ${i}</p>`, base, "manual");
      expect(r.ok).toBe(true);
      base = r.ok ? r.draft.current : base;
    }
    expect(await ds.saveDraft(d.id, A, "<p>vecchia</p>", 3, "manual")).toEqual({ ok: false, reason: "conflict" });
    expect(await ds.saveDraft(d.id, B, "<p>altro</p>", base, "manual")).toEqual({ ok: false, reason: "locked" });
    expect(await ds.setPinned(d.id, 2, true)).toBe(false); // la 2 è già stata potata
    const kept = (await ds.getDraft(d.id))!;
    expect(kept.versions.length).toBe(ds.KEEP_VERSIONS + 1); // ultime 20 + punto di partenza
    expect(kept.versions[0].label).toBe("starting_point");
    expect(await ds.setPinned(d.id, 10, true)).toBe(true);
    const restored = await ds.restoreVersion(d.id, A, 1);
    expect(restored.ok && restored.draft.versions.some((v) => v.number === 10 && v.pinned)).toBe(true);
    await ds.releaseLock(d.id, A);
    const pub = (await ds.publishDraft(d.id))!;
    expect(ds.publishState(pub)).toBe("published");
    const doc = (await store.getDocument(pub.published_document_id!))!;
    expect(doc.status).toBe("ready");
    expect((await store.getProjectChunks(projectId, [doc.id]))[0].text).toContain("quindici giorni");
  });
});

describe.runIf(PG)("regole di accesso dall'app (Postgres)", () => {
  let outsider: import("./types").Repo;
  let sql: import("postgres").Sql;
  beforeAll(async () => {
    const postgres = (await import("postgres")).default;
    sql = postgres(process.env.DATABASE_URL!, { onnotice: () => {} });
    const [{ id }] = await sql`insert into auth.users (email) values ('estraneo@esempio.it') returning id`;
    const { pgRepo } = await import("./pg");
    outsider = pgRepo(process.env.DATABASE_URL!, { uid: id });
  });
  afterAll(async () => { await sql?.end(); });

  it("un estraneo non vede pratiche, documenti, passaggi, chat, playbook, Review e bozze", async () => {
    expect(await outsider.listProjects()).toEqual([]);
    expect(await outsider.getProject(projectId)).toBeNull();
    expect(await outsider.getDocument(docId)).toBeNull();
    expect(await outsider.getProjectChunks(projectId)).toEqual([]);
    expect(await outsider.getPages(docId)).toEqual([]);
    expect(await outsider.listChats(projectId)).toEqual([]);
    expect(await outsider.listPlaybooks()).toEqual([]);
    expect(await outsider.listRuns(projectId)).toEqual([]);
    expect(await outsider.listDrafts(projectId)).toEqual([]);
  });

  it("un estraneo non scrive: niente chat, documenti, pratiche, e i blocchi delle bozze restano intatti", async () => {
    await expect(outsider.createChat(projectId)).rejects.toThrow();
    await expect(outsider.createDocument({ project_id: projectId, name: "x.txt", mime_type: "text/plain", size_bytes: 1 }, Buffer.from("x"))).rejects.toThrow();
    await expect(outsider.createProject({ name: "Intrusa", practice_area: null, shared: true })).rejects.toThrow(/studio/);
    const d = (await ds.listDrafts(projectId))[0];
    expect(await outsider.withDraft(d.id, (x) => x)).toBeNull();
  });

  it("il lavoro in background vede tutto, ma solo perché è il servizio", async () => {
    expect((await (await serviceRepo()).getDocument(docId))?.id).toBe(docId);
  });
});
