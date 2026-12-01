// Aggiornamento dell'archivio della giurisprudenza dalle fonti ufficiali (dati aperti). Lo usano lo script
// scripts/sync-caselaw.ts e il pulsante nelle Impostazioni. Uno alla volta per server; si può ripetere senza doppioni.
import { importConi, importCorte, importOpenGA } from "./sources";
import { countArticles, countByGroup, logSync, replaceArticles, upsertDecisions } from "./store";
import { importCodes, importCostituzione, importGdpr } from "../norms/codes";
import { htmlToPlain } from "../norms/fetch";
import type { Decision } from "./types";

export const SYNC_SOURCES = ["codici", "corte", "openga", "coni"] as const;
export type SyncSource = (typeof SYNC_SOURCES)[number];
const NAMES: Record<SyncSource, string> = { codici: "Codici, Costituzione e GDPR", corte: "Corte costituzionale", openga: "Giustizia amministrativa", coni: "Collegio di Garanzia CONI" };

export interface SyncState { running: boolean; started_at: string | null; message: string; error: string | null }
const g = globalThis as { __macaleggeSync?: SyncState };
const state = (): SyncState => (g.__macaleggeSync ??= { running: false, started_at: null, message: "", error: null });
export const syncState = (): SyncState => ({ ...state() });

export const defaultYears = (now = new Date().getFullYear()) => [now - 1, now];

/** Esegue l'aggiornamento. Restituisce false (senza fare nulla) se ce n'è già uno in corso su questo server. */
export async function runSync(sources: SyncSource[] = [...SYNC_SOURCES], years = defaultYears(),
  log: (msg: string) => void = () => {}): Promise<boolean> {
  const s = state();
  if (s.running) return false;
  Object.assign(s, { running: true, started_at: new Date().toISOString(), message: "avvio", error: null });
  const say = (m: string) => { s.message = m; log(m); };
  const errors: string[] = [];
  try {
    const step = async (src: SyncSource, fn: () => Promise<number>) => {
      const started = new Date().toISOString();
      say(`${NAMES[src]}: scaricamento`);
      try {
        const n = await fn();
        await logSync(src, started, n, src === "codici" ? "articoli" : years.join(","));
        say(src === "codici" ? `${NAMES[src]}: ${n} articoli (testo vigente)` : `${NAMES[src]}: ${n} decisioni (${years.join(", ")})`);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        errors.push(`${NAMES[src]}: ${msg}`);
        await logSync(src, started, 0, `non riuscito: ${msg}`).catch(() => {});
        say(`${NAMES[src]}: non riuscito: ${msg}`);
      }
    };
    // i codici non dipendono dagli anni: si sostituiscono per intero con il testo vigente
    if (sources.includes("codici")) await step("codici", async () => {
      // ogni parte si salva per conto suo: se una fonte non risponde, le altre restano aggiornate
      const problems: string[] = [];
      let n = 0;
      say(`${NAMES.codici}: codici da Normattiva`);
      try { n += await replaceArticles(await importCodes()); } catch (e) { problems.push(`codici: ${e instanceof Error ? e.message : e}`); }
      say(`${NAMES.codici}: GDPR`);
      try { n += await replaceArticles(await importGdpr()); } catch (e) { problems.push(`GDPR: ${e instanceof Error ? e.message : e}`); }
      // la Costituzione articolo per articolo: si salva quel che arriva, senza togliere quel che c'era già
      say(`${NAMES.codici}: Costituzione`);
      const cost = await importCostituzione(htmlToPlain, 139, (k) => say(`${NAMES.codici}: Costituzione, art. ${k} di 139`));
      n += await replaceArticles(cost.rows, cost.missing.length === 0);
      if (cost.missing.length) problems.push(`Costituzione senza ${cost.missing.length} articoli (${cost.missing.slice(0, 8).join(", ")}`
        + `${cost.missing.length > 8 ? "…" : ""}): Normattiva non ha risposto`);
      if (problems.length) throw new Error(`salvati ${n} articoli; ${problems.join("; ")}. Riprova più tardi`);
      return n;
    });
    if (sources.includes("corte")) await step("corte", async () => upsertDecisions(await importCorte(years)));
    if (sources.includes("openga")) await step("openga", async () => {
      let n = 0;
      await importOpenGA(years, (m) => say(`${NAMES.openga}: ${m}`), async (rows: Decision[]) => { n += await upsertDecisions(rows); });
      return n;
    });
    if (sources.includes("coni")) await step("coni", async () => upsertDecisions(await importConi(years)));
    const c = await countByGroup();
    const a = await countArticles();
    say(`finito · nell'archivio: ${Object.values(a).reduce((x, y) => x + y, 0)} articoli dei codici, ${c.corte_costituzionale} Corte costituzionale, ${c.giustizia_amministrativa} giustizia amministrativa, ${c.giustizia_sportiva} giustizia sportiva`);
  } catch (e) {
    errors.push(e instanceof Error ? e.message : String(e));
  } finally {
    s.running = false;
    s.error = errors.length ? errors.join(" · ") : null;
  }
  return true;
}
