// Stesso comportamento dell'archivio della giurisprudenza su file locale e su Postgres (`npm run test:pg`).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

process.env.MACALEGGE_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "macalegge-caselaw-"));
const PG = !!process.env.DATABASE_URL;
const store = await import("./store");
const { mapCorte, mapOpenGA } = await import("./sources");
const { searchQuery } = await import("./pg");

const tar = (n: number, d: string | null, subject = "esclusione dal campionato") =>
  ({ ...mapOpenGA({ NUMERO_PROVVEDIMENTO: 202600000 + n, NOME_SEDE: "TAR LAZIO - ROMA", OGGETTO_RICORSO: subject }, "tar-lazio-sentenze")!, published_on: d });

describe(`archivio della giurisprudenza (${PG ? "Postgres" : "file locale"})`, () => {
  it("si trova dove deve", async () => {
    expect(await store.caseLawLocation()).toBe(PG ? "database" : "file locale");
  });

  it("inserisce, cerca per radice, filtra per corte e legge le massime", async () => {
    const corte = { ...mapCorte({ numero_pronuncia: 10, anno_pronuncia: 2025, testo: "La disciplina del recesso del conduttore nelle locazioni commerciali." }),
      headnotes: [{ number: "1", title: "Locazione", text: "Recesso per gravi motivi." }] };
    expect(await store.upsertDecisions([corte, tar(5, "2026-03-01"), tar(6, "2026-11-20", "appalto pubblico"), tar(7, null)])).toBe(4);
    const r = await store.searchDecisions("recedere il conduttore", ["corte_costituzionale"], 5);
    expect(r.map((d) => d.number)).toEqual(["10"]);
    expect(await store.searchDecisions("esclusione campionato", ["corte_costituzionale"], 5)).toEqual([]);
    expect((await store.searchDecisions("esclusione campionato", ["tar"], 5))[0].seat).toBe("TAR Lazio - Roma");
    expect(await store.getHeadnotes(corte.id)).toEqual([{ number: "1", title: "Locazione", text: "Recesso per gravi motivi." }]);
    expect((await store.getDecision(corte.id))?.year).toBe(2025);
  });

  it("reimportare non crea doppioni; conteggi e ultime decisioni", async () => {
    await store.upsertDecisions([tar(5, "2026-02-01"), tar(5, "2026-03-01")]); // doppione nello stesso blocco: vale l'ultimo
    expect(await store.countByGroup()).toEqual({ corte_costituzionale: 1, giustizia_amministrativa: 3, giustizia_sportiva: 0 });
    const latest = await store.latestDecisions(["tar"], 10);
    expect(latest.map((d) => [d.number, d.published_on])).toEqual([["6", "2026-11-20"], ["5", "2026-03-01"]]);
  });

  it("registro degli aggiornamenti, dal più recente", async () => {
    await store.logSync("corte", new Date().toISOString(), 1, "2025");
    await store.logSync("openga", new Date().toISOString(), 3, "2026");
    expect((await store.lastSyncs(5)).map((l) => [l.source, l.added])).toEqual([["openga", 3], ["corte", 1]]);
  });

  it("caratteri della sintassi di ricerca nella domanda non danno errore", async () => {
    await expect(store.searchDecisions('recesso" OR NOT (* & | ! :', ["corte_costituzionale"], 5)).resolves.toBeDefined();
    expect(searchQuery("!!! ???")).toBeNull();
  });
});
