import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeAll, describe, expect, it } from "vitest";

process.env.MACALEGGE_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "macalegge-review-"));

const store = await import("./store");
const { processDocument } = await import("./process");
const { buildSamplePdf, SAMPLE_NAME } = await import("./sample");
const { SAMPLE_PLAYBOOK } = await import("./sample-playbook");
const { PlaybookInput } = await import("./review-types");
const rs = await import("./review-store");
const { runReview, extractiveJudge } = await import("./review");
type Judge = import("./review").Judge;

let docId = "";
beforeAll(async () => {
  const bytes = await buildSamplePdf();
  docId = (await store.createDocument({ project_id: "demo", name: SAMPLE_NAME, mime_type: "application/pdf", size_bytes: bytes.length }, bytes)).id;
  await processDocument(docId);
});

// giudice finto con esiti noti: verifica il collegamento passaggi -> esiti -> rischio -> citazioni
const scripted = (map: Record<string, import("@macalegge/shared").RuleOutcome>): Judge => ({
  name: "claude",
  async judge({ rule, passages }) {
    return { outcome: map[rule.text] ?? "not_verifiable", reasoning: "test", cite: passages.slice(0, 1).map((p) => p.id) };
  },
});

describe("validazione del playbook", () => {
  it("accetta il playbook di esempio", async () => {
    expect(PlaybookInput.safeParse(SAMPLE_PLAYBOOK).success).toBe(true);
  });
  it("rifiuta un Topic senza posizione non accettabile", async () => {
    const bad = structuredClone(SAMPLE_PLAYBOOK);
    bad.topics[0].positions = bad.topics[0].positions.filter((p) => p.kind !== "not_acceptable");
    expect(PlaybookInput.safeParse(bad).success).toBe(false);
  });
  it("rifiuta il testo ideale sulla posizione non accettabile", async () => {
    const bad = structuredClone(SAMPLE_PLAYBOOK);
    bad.topics[0].positions.find((p) => p.kind === "not_acceptable")!.ideal_language = "x";
    expect(PlaybookInput.safeParse(bad).success).toBe(false);
  });
  it("rifiuta una posizione senza regole e una regola vuota", async () => {
    const a = structuredClone(SAMPLE_PLAYBOOK);
    a.topics[0].positions[0].rules = [];
    expect(PlaybookInput.safeParse(a).success).toBe(false);
    const b = structuredClone(SAMPLE_PLAYBOOK);
    b.topics[0].positions[0].rules[0].text = "   ";
    expect(PlaybookInput.safeParse(b).success).toBe(false);
  });
});

describe("motore della Review", () => {
  const pb = () => ({ ...structuredClone(SAMPLE_PLAYBOOK), id: "pb", created_at: "", updated_at: "" });

  it("calcola il rischio dagli esiti: clausola non accettabile rilevata => alto", async () => {
    const res = await runReview(pb(), await store.getProjectChunks("demo"), scripted({
      "Il conduttore può recedere per gravi motivi con preavviso non superiore a sei mesi.": "met",
      "Il locatore può recedere liberamente prima della scadenza.": "detected",
    }));
    const recesso = res.find((t) => t.topic_id === pb().topics[1].id)!;
    expect(recesso.risk).toBe("high");
  });

  it("partenza rispettata e nessuna clausola vietata => nessun rischio", async () => {
    const res = await runReview(pb(), await store.getProjectChunks("demo"), scripted({
      "La durata iniziale è di almeno sei anni.": "met",
      "È previsto il rinnovo tacito alla prima scadenza.": "met",
      "La durata iniziale è inferiore a sei anni.": "not_detected",
    }));
    expect(res[0].risk).toBe("none");
  });

  it("una regola non giudicata e nessuna smentita => non verificabile, con il conteggio giusto", async () => {
    const res = await runReview(pb(), await store.getProjectChunks("demo"), scripted({
      "Il canone è indicato in cifre.": "met",
      "L'aggiornamento supera il 75% della variazione ISTAT o non ha un limite.": "not_detected",
    }));
    const canone = res.find((t) => t.topic_id === pb().topics[2].id)!;
    expect(canone.risk).toBe("not_verifiable");
    expect(canone.reasoning).toMatch(/^1 regola non è stata giudicata/);
  });

  it("cita passaggi veri: l'offset evidenzia esattamente il testo citato", async () => {
    const res = await runReview(pb(), await store.getProjectChunks("demo"), scripted({}));
    const cites = res.flatMap((t) => t.rules.flatMap((r) => r.citations));
    expect(cites.length).toBeGreaterThan(0);
    for (const c of cites) {
      const page = (await store.getPages(c.document_id)).find((p) => p.page === c.page)!.text;
      expect(page.slice(c.start, c.end)).toBe(c.passage);
    }
    for (const t of res) { // i numeri ripartono da 1 in ogni Topic e non si ripetono al suo interno
      const nums = t.rules.flatMap((r) => r.citations.map((c) => c.number));
      expect(new Set(nums).size).toBe(nums.length);
    }
  });

  it("un tema assente dal contratto risulta 'non trovato'", async () => {
    const res = await runReview(pb(), await store.getProjectChunks("demo"), extractiveJudge);
    const assic = res.find((t) => t.topic_id === pb().topics[3].id)!;
    expect(assic.risk).toBe("not_found");
    // i temi che il contratto tratta non risultano "non trovato" (Durata, Recesso, Canone e aggiornamento)
    for (const i of [0, 1, 2]) expect(res.find((t) => t.topic_id === pb().topics[i].id)!.nothing_found).toBe(false);
    expect(assic.rules.every((r) => r.citations.length === 0)).toBe(true);
  });

  it("in modalità di prova nessuna regola riceve un esito inventato", async () => {
    const res = await runReview(pb(), await store.getProjectChunks("demo"), extractiveJudge);
    const outcomes = res.flatMap((t) => t.rules.map((r) => r.outcome));
    expect(outcomes.every((o) => o === "not_verifiable")).toBe(true);
  });
});

describe("esecuzione e salvataggio", () => {
  it("porta l'esecuzione a 'done' e conserva uno snapshot del playbook", async () => {
    const saved = await rs.createPlaybook(SAMPLE_PLAYBOOK);
    const run = await rs.createRun("demo", saved, [docId]);
    await rs.executeRun(run.id);
    const done = (await rs.getRun(run.id))!;
    expect(done.status).toBe("done");
    expect(done.results).toHaveLength(SAMPLE_PLAYBOOK.topics.length);
    // modificare il playbook dopo non cambia lo snapshot
    await rs.savePlaybook(saved.id, { ...SAMPLE_PLAYBOOK, name: "Rinominato" }, saved.updated_at);
    expect((await rs.getRun(run.id))!.playbook_snapshot.name).toBe(SAMPLE_PLAYBOOK.name);
  });

  it("rifiuta un salvataggio basato su una versione vecchia", async () => {
    const saved = await rs.createPlaybook(SAMPLE_PLAYBOOK);
    await new Promise((r) => setTimeout(r, 5));
    const first = await rs.savePlaybook(saved.id, { ...SAMPLE_PLAYBOOK, name: "A" }, saved.updated_at);
    expect(first.ok).toBe(true);
    const second = await rs.savePlaybook(saved.id, { ...SAMPLE_PLAYBOOK, name: "B" }, saved.updated_at);
    expect(second).toMatchObject({ ok: false, reason: "conflict" });
  });
});
