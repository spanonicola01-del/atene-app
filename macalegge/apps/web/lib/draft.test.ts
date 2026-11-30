import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

process.env.MACALEGGE_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "macalegge-draft-"));

const { exportDocx, importDocx, htmlToText, sanitizeHtml } = await import("./docx");
const ds = await import("./draft-store");
const store = await import("./store");
const { extractPages, DOCX } = await import("./process");
const { answerFromDocuments } = await import("./answer");

const SAMPLE = "<h1>Lettera di diffida</h1><p>Gentile <strong>Esempio S.r.l.</strong>,</p><ol><li><p>primo punto</p></li><li><p>secondo <em>punto</em></p></li></ol><ul><li><p>nota</p></li></ul><blockquote><p>citazione</p></blockquote><p>Distinti saluti.</p>";

describe("HTML delle bozze", () => {
  it("toglie script, attributi e gestori di eventi", async () => {
    const out = sanitizeHtml('<p onclick="x()" style="color:red">ciao<script>alert(1)</script><img src=x onerror=alert(1)></p><a href="javascript:x">link</a>');
    expect(out).toBe("<p>ciao</p>link");
  });
  it("normalizza i tag equivalenti", async () => {
    expect(sanitizeHtml("<b>a</b><i>b</i><h5>c</h5>")).toBe("<strong>a</strong><em>b</em><h3>c</h3>");
  });
  it("estrae il testo a blocchi, con la numerazione degli elenchi", async () => {
    expect(htmlToText(SAMPLE)).toBe("Lettera di diffida\n\nGentile Esempio S.r.l.,\n\n1. primo punto\n\n2. secondo punto\n\n• nota\n\ncitazione\n\nDistinti saluti.");
  });
});

describe("Word", () => {
  it("esporta un .docx vero e lo reimporta senza perdere testo, titoli, grassetto ed elenchi", async () => {
    const bytes = await exportDocx(SAMPLE, "Diffida");
    expect(bytes.subarray(0, 2).toString()).toBe("PK"); // un .docx è uno zip
    const back = await importDocx(bytes);
    expect(back).toContain("<h1>Lettera di diffida</h1>");
    expect(back).toContain("<strong>Esempio S.r.l.</strong>");
    expect(back).toMatch(/<ol><li>primo punto<\/li><li>secondo <em>punto<\/em><\/li><\/ol>/);
    expect(htmlToText(back)).toContain("Distinti saluti.");
  });
  it("un .docx caricato nella pratica diventa testo citabile", async () => {
    const pages = await extractPages(await exportDocx(SAMPLE, "x"), DOCX);
    expect(pages).toHaveLength(1);
    expect(pages[0].text).toContain("secondo punto");
  });
});

describe("bozze e versioni", () => {
  const A = "sessione-a", B = "sessione-b";

  it("salva una nuova versione partendo da quella corrente", async () => {
    const d = await ds.createDraft("demo", "Diffida", SAMPLE);
    expect((await ds.acquireLock(d.id, A)).ok).toBe(true);
    const r = await ds.saveDraft(d.id, A, "<p>v2</p>", 1, "manual");
    expect(r.ok && r.draft.current).toBe(2);
  });

  it("un secondo modificatore è bloccato finché il primo tiene la bozza", async () => {
    const d = await ds.createDraft("demo", "Bloccata", SAMPLE);
    await ds.acquireLock(d.id, A);
    expect(await ds.acquireLock(d.id, B)).toEqual({ ok: false, reason: "locked" });
    expect(await ds.saveDraft(d.id, B, "<p>x</p>", 1, "manual")).toEqual({ ok: false, reason: "locked" });
    await ds.releaseLock(d.id, A);
    expect((await ds.acquireLock(d.id, B)).ok).toBe(true);
  });

  it("rifiuta un salvataggio partito da una versione vecchia", async () => {
    const d = await ds.createDraft("demo", "Conflitto", SAMPLE);
    await ds.saveDraft(d.id, A, "<p>v2</p>", 1, "manual");
    expect(await ds.saveDraft(d.id, A, "<p>v2 bis</p>", 1, "manual")).toEqual({ ok: false, reason: "conflict" });
  });

  it("il salvataggio automatico senza modifiche non crea versioni", async () => {
    const d = await ds.createDraft("demo", "Uguale", "<p>a</p>");
    const r = await ds.saveDraft(d.id, A, "<p>a</p>", 1, "autosave");
    expect(r.ok && r.draft.versions.length).toBe(1);
  });

  it("ripristinare non cancella niente: la versione ripristinata diventa una nuova versione", async () => {
    const d = await ds.createDraft("demo", "Ripristino", "<p>uno</p>");
    await ds.saveDraft(d.id, A, "<p>due</p>", 1, "manual");
    const r = await ds.restoreVersion(d.id, A, 1);
    expect(r.ok && r.draft.current).toBe(3);
    expect(r.ok && ds.currentHtml(r.draft)).toBe("<p>uno</p>");
    expect(r.ok && r.draft.versions.map((v) => v.number)).toEqual([1, 2, 3]);
  });

  it("tiene le ultime 20 versioni più punto di partenza e versioni fissate", async () => {
    const d = await ds.createDraft("demo", "Tante", "<p>0</p>");
    await ds.saveDraft(d.id, A, "<p>1</p>", 1, "manual");
    await ds.setPinned(d.id, 2, true);
    for (let i = 2; i <= 30; i++) await ds.saveDraft(d.id, A, `<p>${i}</p>`, i, "manual");
    const nums = (await ds.getDraft(d.id))!.versions.map((v) => v.number);
    expect(nums).toContain(1);
    expect(nums).toContain(2);
    expect(nums.length).toBe(22);
    expect(Math.max(...nums)).toBe(31);
  });

  it("dopo Pubblica la chat cita il testo della bozza; le modifiche successive restano 'non pubblicate'", async () => {
    const d = await ds.createDraft("demo", "Diffida pubblicata", "<p>Il termine per adempiere è di quindici giorni dal ricevimento.</p>");
    expect(ds.publishState(d)).toBe("not_published");
    const p = (await ds.publishDraft(d.id))!;
    expect(ds.publishState(p)).toBe("published");
    const a = answerFromDocuments("termine per adempiere", await store.getProjectChunks("demo"));
    expect(a.citations[0]?.passage).toMatch(/quindici giorni/);
    await ds.saveDraft(d.id, A, "<p>Il termine è di trenta giorni.</p>", p.current, "manual");
    expect(ds.publishState((await ds.getDraft(d.id))!)).toBe("unpublished_changes");
  });

  it("una bozza senza titolo prende il nome dalla prima riga al primo salvataggio", async () => {
    const d = await ds.createDraft("demo", "", "<p></p>");
    expect(d.name).toBe(ds.UNTITLED);
    const r = await ds.saveDraft(d.id, A, "<h1>Ricorso per decreto ingiuntivo</h1><p>testo</p>", 1, "manual");
    expect(r.ok && r.draft.name).toBe("Ricorso per decreto ingiuntivo");
    const r2 = await ds.saveDraft(d.id, A, "<h1>Altro titolo</h1>", 2, "manual");
    expect(r2.ok && r2.draft.name).toBe("Ricorso per decreto ingiuntivo"); // non cambia più da solo
  });
});
