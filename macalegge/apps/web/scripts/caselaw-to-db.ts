// Copia l'archivio locale della giurisprudenza (.data/caselaw.db) nel database di DATABASE_URL.
// Serve alle prove su Postgres e a riempire un database senza riscaricare tutto dalle fonti.
// Copia anche tutti gli articoli dei codici, se ci sono.
// Uso: npx tsx scripts/caselaw-to-db.ts [--courts corte_costituzionale,tar] [--file percorso/caselaw.db]
import path from "node:path";
import { openCaseLaw } from "../lib/caselaw/db";
import { caseLawLocation, countArticles, countByGroup, replaceArticles, upsertDecisions } from "../lib/caselaw/store";
import type { LawArticle } from "../lib/norms/codes";
import type { Decision, Headnote } from "../lib/caselaw/types";

const arg = (name: string) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : null; };

async function main() {
  if ((await caseLawLocation()) !== "database") throw new Error("manca DATABASE_URL");
  const src = openCaseLaw(arg("file") ?? path.join(process.cwd(), ".data", "caselaw.db"));
  const courts = arg("courts")?.split(",").map((s) => s.trim()).filter(Boolean) ?? null;
  const rows = (courts
    ? src.prepare(`select * from decisions where court in (${courts.map(() => "?").join(",")})`).all(...courts)
    : src.prepare("select * from decisions").all()) as unknown as Decision[];
  const notes = new Map<string, Headnote[]>();
  for (const n of src.prepare("select * from headnotes").all() as unknown as (Headnote & { decision_id: string })[]) {
    notes.set(n.decision_id, [...(notes.get(n.decision_id) ?? []), { number: n.number, title: n.title, text: n.text }]);
  }
  for (const d of rows) if (d.court === "corte_costituzionale") d.headnotes = notes.get(d.id) ?? [];
  await upsertDecisions(rows);
  const articles = src.prepare("select * from law_articles").all() as unknown as LawArticle[];
  if (articles.length) await replaceArticles(articles);
  console.log(`copiate ${rows.length} decisioni e ${articles.length} articoli · nel database:`, await countByGroup(), await countArticles());
  process.exit();
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
