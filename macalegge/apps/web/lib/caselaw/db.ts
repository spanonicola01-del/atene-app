// Indice locale della giurisprudenza pubblica (SQLite integrato in Node, ricerca FTS5).
// In produzione è la tabella case_decisions in Postgres (schema.sql); qui la forma dei dati è la stessa.
// Si indicizzano le parole già ridotte alla radice italiana (`terms`), così "aggiornamento" trova "aggiornato".
import path from "node:path";
import fs from "node:fs";
import type { DatabaseSync as DB } from "node:sqlite";
import { terms } from "@macalegge/shared";
import { SOURCE_GROUPS, type Court, type Decision, type Headnote, type SourceGroup } from "./types";
import type { CodeKey, LawArticle } from "../norms/codes";

export * from "./types";

const COLS = ["id", "court", "seat", "section", "decision_type", "number", "year", "published_on", "appeal_number",
  "subject", "outcome", "source_url", "dataset", "full_text", "ecli"] as const;

let db: DB | null = null;

export function openCaseLaw(file?: string): DB {
  if (db && !file) return db;
  // getBuiltinModule: il bundler di Next non risolve "node:sqlite" (modulo integrato recente); così si carica a runtime
  const { DatabaseSync } = process.getBuiltinModule("node:sqlite") as typeof import("node:sqlite");
  const target = file ?? path.join(process.env.MACALEGGE_DATA_DIR ?? path.join(process.cwd(), ".data"), "caselaw.db");
  if (target !== ":memory:") fs.mkdirSync(path.dirname(target), { recursive: true });
  const conn = new DatabaseSync(target);
  conn.exec(`
    pragma journal_mode = wal;
    create table if not exists decisions (${COLS.map((c) => `${c} ${c === "year" ? "integer" : "text"}`).join(", ")}, primary key (id));
    create index if not exists decisions_court on decisions (court, year);
    create virtual table if not exists decisions_fts using fts5(id unindexed, body, tokenize = "unicode61 remove_diacritics 2");
    create table if not exists sync_log (source text, started_at text, finished_at text, added integer, note text);
    create table if not exists norms_cache (key text primary key, json text not null, fetched_at text not null);
    create table if not exists headnotes (decision_id text not null, number text not null, title text, text text not null, primary key (decision_id, number));
    create table if not exists law_articles (id text primary key, code text not null, article text not null, heading text, path text,
      text text not null, url text not null, nir_id text not null, vigenza text);
    create virtual table if not exists law_search using fts5(id unindexed, head, body, tokenize = "unicode61 remove_diacritics 2");
  `);
  if (!file) db = conn;
  return conn;
}

/** Testo indicizzato: oggetto, esito, numero e (se c'è) testo integrale, ridotti alla radice. */
function indexBody(d: Decision) {
  const notes = (d.headnotes ?? []).map((h) => `${h.title} ${h.text}`);
  return terms([d.seat, d.subject, d.outcome, d.full_text, d.number, d.appeal_number, ...notes].filter(Boolean).join(" ")).join(" ");
}

export function upsertDecisions(rows: Decision[], conn = openCaseLaw()): number {
  const ins = conn.prepare(`insert or replace into decisions (${COLS.join(",")}) values (${COLS.map(() => "?").join(",")})`);
  const del = conn.prepare("delete from decisions_fts where id = ?");
  const fts = conn.prepare("insert into decisions_fts (id, body) values (?, ?)");
  const delNotes = conn.prepare("delete from headnotes where decision_id = ?");
  const insNote = conn.prepare("insert or replace into headnotes values (?, ?, ?, ?)");
  conn.exec("begin");
  try {
    for (const d of rows) {
      ins.run(...COLS.map((c) => (d[c] ?? null) as string | number | null));
      del.run(d.id);
      fts.run(d.id, indexBody(d));
      if (d.headnotes) {
        delNotes.run(d.id);
        for (const h of d.headnotes) insNote.run(d.id, h.number, h.title, h.text);
      }
    }
    conn.exec("commit");
  } catch (e) {
    conn.exec("rollback");
    throw e;
  }
  return rows.length;
}

export function searchDecisions(query: string, courts: Court[], limit = 5, conn = openCaseLaw()): (Decision & { score: number })[] {
  const q = [...new Set(terms(query))].filter((t) => /^[a-z0-9]+$/.test(t));
  if (!q.length || !courts.length) return [];
  // prefisso (*) sulla radice: "recess" trova "recesso" e "recessi" anche se indicizzati in forma diversa
  const match = q.map((t) => `${t}*`).join(" OR ");
  const rows = conn.prepare(`
    select d.*, bm25(decisions_fts) as score from decisions_fts
    join decisions d on d.id = decisions_fts.id
    where decisions_fts match ? and d.court in (${courts.map(() => "?").join(",")})
    order by score limit ?`).all(match, ...courts, limit) as unknown as (Decision & { score: number })[];
  return rows;
}

export function getHeadnotes(id: string, conn = openCaseLaw()): Headnote[] {
  return conn.prepare("select number, title, text from headnotes where decision_id = ? order by number").all(id) as unknown as Headnote[];
}

export function getDecision(id: string, conn = openCaseLaw()): Decision | null {
  return (conn.prepare("select * from decisions where id = ?").get(id) as unknown as Decision) ?? null;
}

export function countByGroup(conn = openCaseLaw()): Record<SourceGroup, number> {
  const rows = conn.prepare("select court, count(*) as n from decisions group by court").all() as { court: Court; n: number }[];
  const out = { corte_costituzionale: 0, giustizia_amministrativa: 0, giustizia_sportiva: 0 } as Record<SourceGroup, number>;
  for (const [g, def] of Object.entries(SOURCE_GROUPS)) {
    out[g as SourceGroup] = rows.filter((r) => (def.courts as Court[]).includes(r.court)).reduce((s, r) => s + Number(r.n), 0);
  }
  return out;
}

export function logSync(source: string, started: string, added: number, note = "", conn = openCaseLaw()) {
  conn.prepare("insert into sync_log values (?, ?, ?, ?, ?)").run(source, started, new Date().toISOString(), added, note);
}

/** Ultime decisioni pubblicate nell'indice, per la pagina Novità. */
export function latestDecisions(courts: Court[], limit = 10, conn = openCaseLaw()): Decision[] {
  if (!courts.length) return [];
  return conn.prepare(`select * from decisions where court in (${courts.map(() => "?").join(",")}) and published_on is not null
    order by published_on desc, id desc limit ?`).all(...courts, limit) as unknown as Decision[];
}

export function lastSyncs(limit = 5, conn = openCaseLaw()): { source: string; started_at: string; finished_at: string | null; added: number; note: string }[] {
  return conn.prepare("select source, started_at, finished_at, added, note from sync_log order by rowid desc limit ?").all(limit) as never;
}

// ------------------------------------------------------------------ articoli dei codici (testo vigente da Normattiva)
/** Testo indicizzato di un articolo, in due parti: la rubrica (dice di cosa parla l'articolo, pesa di più) e il resto. */
export function articleBody(a: LawArticle): { head: string; body: string } {
  return { head: terms(a.heading ?? "").join(" "), body: terms([a.path, a.text].filter(Boolean).join(" ")).join(" ") };
}
const HEAD_WEIGHT = 8;
const ART_COLS = ["id", "code", "article", "heading", "path", "text", "url", "nir_id", "vigenza"] as const;

/** Sostituisce tutti gli articoli dei codici presenti in `rows` (gli abrogati nel frattempo spariscono).
 *  Con `replace = false` aggiunge o aggiorna e basta (lettura incompleta: chi manca resta com'era). */
export function replaceArticles(rows: LawArticle[], replace = true, conn = openCaseLaw()): number {
  const codes = [...new Set(rows.map((r) => r.code))];
  const ins = conn.prepare(`insert or replace into law_articles (${ART_COLS.join(",")}) values (${ART_COLS.map(() => "?").join(",")})`);
  const fts = conn.prepare("insert into law_search (id, head, body) values (?, ?, ?)");
  conn.exec("begin");
  try {
    if (replace) for (const c of codes) {
      conn.prepare("delete from law_search where id in (select id from law_articles where code = ?)").run(c);
      conn.prepare("delete from law_articles where code = ?").run(c);
    }
    else for (const a of rows) conn.prepare("delete from law_search where id = ?").run(a.id);
    for (const a of rows) { const b = articleBody(a); ins.run(...ART_COLS.map((c) => a[c] ?? null)); fts.run(a.id, b.head, b.body); }
    conn.exec("commit");
  } catch (e) { conn.exec("rollback"); throw e; }
  return rows.length;
}

/** Radici della domanda per gli articoli, accorciate a 6 lettere: "obblighi" (obbligh) trova anche "obbligazioni". */
export function articleTerms(query: string): string[] {
  return [...new Set(terms(query).filter((t) => /^[a-z0-9]+$/.test(t)).map((t) => t.slice(0, 6)))];
}

export function searchArticles(query: string, limit = 3, conn = openCaseLaw()): (LawArticle & { score: number })[] {
  const q = articleTerms(query);
  if (!q.length) return [];
  return conn.prepare(`select a.*, bm25(law_search, 0, ${HEAD_WEIGHT}, 1) as score from law_search join law_articles a on a.id = law_search.id
    where law_search match ? order by score limit ?`).all(q.map((t) => `${t}*`).join(" OR "), limit) as unknown as (LawArticle & { score: number })[];
}

export function getArticles(ids: string[], conn = openCaseLaw()): LawArticle[] {
  if (!ids.length) return [];
  return conn.prepare(`select * from law_articles where id in (${ids.map(() => "?").join(",")})`).all(...ids) as unknown as LawArticle[];
}

export function countArticles(conn = openCaseLaw()): Record<CodeKey, number> {
  const out = { cost: 0, preleggi: 0, cc: 0, cpc: 0 } as Record<CodeKey, number>;
  for (const r of conn.prepare("select code, count(*) as n from law_articles group by code").all() as { code: CodeKey; n: number }[]) out[r.code] = Number(r.n);
  return out;
}
