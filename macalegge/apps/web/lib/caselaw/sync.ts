// Aggiornamento dell'archivio della giurisprudenza dalle fonti ufficiali (dati aperti). Lo usano lo script
// scripts/sync-caselaw.ts e il pulsante nelle Impostazioni. Uno alla volta per server; si può ripetere senza doppioni.
import { importConi, importCorte, importOpenGA } from "./sources";
import { countByGroup, logSync, upsertDecisions } from "./store";
import type { Decision } from "./types";

export const SYNC_SOURCES = ["corte", "openga", "coni"] as const;
export type SyncSource = (typeof SYNC_SOURCES)[number];
const NAMES: Record<SyncSource, string> = { corte: "Corte costituzionale", openga: "Giustizia amministrativa", coni: "Collegio di Garanzia CONI" };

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
        await logSync(src, started, n, years.join(","));
        say(`${NAMES[src]}: ${n} decisioni (${years.join(", ")})`);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        errors.push(`${NAMES[src]}: ${msg}`);
        await logSync(src, started, 0, `non riuscito: ${msg}`).catch(() => {});
        say(`${NAMES[src]}: non riuscito: ${msg}`);
      }
    };
    if (sources.includes("corte")) await step("corte", async () => upsertDecisions(await importCorte(years)));
    if (sources.includes("openga")) await step("openga", async () => {
      let n = 0;
      await importOpenGA(years, (m) => say(`${NAMES.openga}: ${m}`), async (rows: Decision[]) => { n += await upsertDecisions(rows); });
      return n;
    });
    if (sources.includes("coni")) await step("coni", async () => upsertDecisions(await importConi(years)));
    const c = await countByGroup();
    say(`finito · nell'archivio: ${c.corte_costituzionale} Corte costituzionale, ${c.giustizia_amministrativa} giustizia amministrativa, ${c.giustizia_sportiva} giustizia sportiva`);
  } catch (e) {
    errors.push(e instanceof Error ? e.message : String(e));
  } finally {
    s.running = false;
    s.error = errors.length ? errors.join(" · ") : null;
  }
  return true;
}
