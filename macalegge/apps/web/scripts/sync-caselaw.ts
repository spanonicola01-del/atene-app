// Aggiorna l'archivio della giurisprudenza pubblica: nel database se c'è DATABASE_URL, altrimenti nel file locale.
// Uso: npx tsx scripts/sync-caselaw.ts [--sources corte,openga,coni] [--years 2025,2026]
// Dietro un proxy (es. ambiente cloud di sviluppo) serve NODE_USE_ENV_PROXY=1.
// Online lo stesso aggiornamento si avvia da Impostazioni → Archivio della giurisprudenza.
import { defaultYears, runSync, SYNC_SOURCES, type SyncSource } from "../lib/caselaw/sync";
import { syncState } from "../lib/caselaw/sync";
import { caseLawLocation } from "../lib/caselaw/store";

const arg = (name: string, def: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return (i > 0 ? process.argv[i + 1] : def).split(",").map((s) => s.trim()).filter(Boolean);
};
const now = new Date().getFullYear();
const sources = arg("sources", SYNC_SOURCES.join(",")).filter((s): s is SyncSource => (SYNC_SOURCES as readonly string[]).includes(s));
const years = arg("years", defaultYears(now).join(",")).map(Number).filter((y) => y >= 1956 && y <= now);

async function main() {
  console.log(`archivio: ${await caseLawLocation()}`);
  await runSync(sources, years, (m) => console.log(m));
  const err = syncState().error;
  if (err) { console.error(err); process.exitCode = 1; }
  process.exit();
}

main();
