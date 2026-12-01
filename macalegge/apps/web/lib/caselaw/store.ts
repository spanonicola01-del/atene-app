// Archivio della giurisprudenza: nel database (Supabase) se l'app ne ha uno, altrimenti nel file locale (sviluppo, prove).
// Le pagine e le route usano solo queste funzioni.
import { databaseSql } from "../db";
import * as local from "./db";
import type { Court, Decision, Headnote, SourceGroup } from "./types";
import type { SyncEntry } from "./pg";
import type { CodeKey, LawArticle } from "../norms/codes";

export * from "./types";
export type { SyncEntry };

async function pg() {
  const sql = await databaseSql();
  if (!sql) return null;
  const { pgCaseLaw } = await import("./pg");
  return pgCaseLaw(sql);
}

export const caseLawLocation = async () => ((await databaseSql()) ? "database" : "file locale");

export async function searchDecisions(query: string, courts: Court[], limit = 5): Promise<(Decision & { score: number })[]> {
  const p = await pg();
  return p ? p.search(query, courts, limit) : local.searchDecisions(query, courts, limit);
}
export async function getHeadnotes(id: string): Promise<Headnote[]> {
  const p = await pg();
  return p ? p.headnotes(id) : local.getHeadnotes(id);
}
export async function getDecision(id: string): Promise<Decision | null> {
  const p = await pg();
  return p ? p.get(id) : local.getDecision(id);
}
export async function countByGroup(): Promise<Record<SourceGroup, number>> {
  const p = await pg();
  return p ? p.countByGroup() : local.countByGroup();
}
export async function latestDecisions(courts: Court[], limit = 10): Promise<Decision[]> {
  const p = await pg();
  return p ? p.latest(courts, limit) : local.latestDecisions(courts, limit);
}
export async function upsertDecisions(rows: Decision[]): Promise<number> {
  const p = await pg();
  return p ? p.upsert(rows) : local.upsertDecisions(rows);
}
export async function logSync(source: string, started: string, added: number, note = ""): Promise<void> {
  const p = await pg();
  return p ? p.logSync(source, started, added, note) : local.logSync(source, started, added, note);
}
export async function lastSyncs(limit = 5): Promise<SyncEntry[]> {
  const p = await pg();
  return p ? p.lastSyncs(limit) : local.lastSyncs(limit);
}

// articoli dei codici
export async function replaceArticles(rows: LawArticle[], replace = true): Promise<number> {
  const p = await pg();
  return p ? p.replaceArticles(rows, replace) : local.replaceArticles(rows, replace);
}
export async function searchArticles(query: string, limit = 3): Promise<(LawArticle & { score: number })[]> {
  const p = await pg();
  return p ? p.searchArticles(query, limit) : local.searchArticles(query, limit);
}
export async function getArticles(ids: string[]): Promise<LawArticle[]> {
  const p = await pg();
  return p ? p.getArticles(ids) : local.getArticles(ids);
}
export async function countArticles(): Promise<Record<CodeKey, number>> {
  const p = await pg();
  return p ? p.countArticles() : local.countArticles();
}
