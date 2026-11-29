// Aggiorna l'indice locale della giurisprudenza pubblica.
// Uso: npx tsx scripts/sync-caselaw.ts [--sources corte,openga,coni] [--years 2025,2026]
// Dietro un proxy (es. ambiente cloud di sviluppo) serve NODE_USE_ENV_PROXY=1.
// In produzione sono i job `caselaw.sync` (mensile) e `sportlaw.sync` (settimanale).
import { countByGroup, logSync, upsertDecisions } from "../lib/caselaw/db";
import { importConi, importCorte, importOpenGA } from "../lib/caselaw/sources";

const arg = (name: string, def: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return (i > 0 ? process.argv[i + 1] : def).split(",").map((s) => s.trim()).filter(Boolean);
};
const now = new Date().getFullYear();
const sources = arg("sources", "corte,openga,coni");
const years = arg("years", `${now - 1},${now}`).map(Number).filter((y) => y >= 1956 && y <= now);

async function run(name: string, fn: () => Promise<Parameters<typeof upsertDecisions>[0]>) {
  const started = new Date().toISOString();
  try {
    const rows = await fn();
    upsertDecisions(rows);
    logSync(name, started, rows.length);
    console.log(`${name}: ${rows.length} decisioni (${years.join(", ")})`);
  } catch (e) {
    logSync(name, started, 0, String(e));
    console.error(`${name}: non riuscito: ${e instanceof Error ? e.message : e}`);
    process.exitCode = 1;
  }
}

async function main() {
  if (sources.includes("corte")) await run("corte_costituzionale", () => importCorte(years));
  if (sources.includes("openga")) await run("openga", () => importOpenGA(years, (m) => process.stdout.write(`  ${m}\r`)));
  if (sources.includes("coni")) await run("coni", () => importConi(years));
  console.log("Totale nell'indice:", countByGroup());
}

main();
