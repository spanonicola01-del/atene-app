// Archivio della giurisprudenza su Postgres (Supabase): stesse funzioni dell'archivio locale (db.ts).
// Dati pubblici uguali per tutti: si legge e si scrive con il ruolo di servizio, la richiesta non porta dati dello studio.
// La ricerca usa le stesse parole ridotte alla radice dell'archivio locale (`terms`), in un tsvector "simple".
import type postgres from "postgres";
import { terms } from "@macalegge/shared";
import { SOURCE_GROUPS, type Court, type Decision, type Headnote, type SourceGroup } from "./types";
import { emptyCounts, type CodeKey, type LawArticle } from "../norms/codes";
import { articleBody, articleTerms } from "./db";

type Sql = postgres.Sql;
type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const service = <T>(sql: Sql, fn: (t: postgres.TransactionSql) => Promise<T>) =>
  sql.begin(async (t) => { await t.unsafe("set local role service_role"); return fn(t); }) as Promise<T>;

const COLS = ["id", "court", "seat", "section", "decision_type", "number", "year", "published_on", "appeal_number",
  "subject", "outcome", "source_url", "dataset", "full_text", "ecli"] as const;
const SELECT = COLS.map((c) => (c === "published_on" ? "to_char(published_on, 'YYYY-MM-DD') as published_on" : c)).join(", ");

const decision = (r: Row): Decision => Object.fromEntries(COLS.map((c) => [c, r[c] ?? null])) as unknown as Decision;

/** Testo indicizzato: lo stesso dell'archivio locale (oggetto, esito, numero, testo, massime), ridotto alla radice. */
export function searchBody(d: Decision): string {
  const notes = (d.headnotes ?? []).map((h) => `${h.title} ${h.text}`);
  return terms([d.seat, d.subject, d.outcome, d.full_text, d.number, d.appeal_number, ...notes].filter(Boolean).join(" ")).join(" ");
}

/** Domanda -> tsquery con prefisso su ogni radice ("recess:* | conduttor:*"); null se non resta nessuna parola. */
export function searchQuery(query: string): string | null {
  const q = [...new Set(terms(query))].filter((t) => /^[a-z0-9]+$/.test(t));
  return q.length ? q.map((t) => `${t}:*`).join(" | ") : null;
}

export function pgCaseLaw(sql: Sql) {
  return {
    async search(query: string, courts: Court[], limit = 5): Promise<(Decision & { score: number })[]> {
      const q = searchQuery(query);
      if (!q || !courts.length) return [];
      const rows = await service(sql, (t) => t.unsafe(
        `select ${SELECT}, ts_rank(search, to_tsquery('simple', $1)) as score from case_decisions
         where search @@ to_tsquery('simple', $1) and court::text = any($2::text[])
         order by score desc, id limit $3`, [q, courts, limit]));
      return rows.map((r) => ({ ...decision(r), score: -Number(r.score) })); // come bm25: più basso = più pertinente
    },

    async headnotes(id: string): Promise<Headnote[]> {
      const rows = await service(sql, (t) => t`select number, title, text from case_headnotes where decision_id = ${id} order by number`);
      return rows.map((r) => ({ number: r.number, title: r.title, text: r.text }));
    },

    async get(id: string): Promise<Decision | null> {
      const [r] = await service(sql, (t) => t.unsafe(`select ${SELECT} from case_decisions where id = $1`, [id]));
      return r ? decision(r) : null;
    },

    async countByGroup(): Promise<Record<SourceGroup, number>> {
      const rows = await service(sql, (t) => t`select court::text as court, count(*)::int as n from case_decisions group by court`);
      const out = { corte_costituzionale: 0, giustizia_amministrativa: 0, giustizia_sportiva: 0 } as Record<SourceGroup, number>;
      for (const [g, def] of Object.entries(SOURCE_GROUPS)) {
        out[g as SourceGroup] = rows.filter((r) => (def.courts as Court[]).includes(r.court)).reduce((s, r) => s + Number(r.n), 0);
      }
      return out;
    },

    async latest(courts: Court[], limit = 10): Promise<Decision[]> {
      if (!courts.length) return [];
      const rows = await service(sql, (t) => t.unsafe(
        `select ${SELECT} from case_decisions where court::text = any($1::text[]) and published_on is not null
         order by published_on desc, id desc limit $2`, [courts, limit]));
      return rows.map(decision);
    },

    /** Inserisce o aggiorna a blocchi; le massime di una decisione si sostituiscono solo se la decisione le porta. */
    async upsert(input: Decision[], batch = 500): Promise<number> {
      // nei dati aperti la stessa decisione può comparire due volte: vale l'ultima (come nell'archivio locale)
      const rows = [...new Map(input.map((d) => [d.id, d])).values()];
      for (let i = 0; i < rows.length; i += batch) {
        const part = rows.slice(i, i + batch);
        const data = part.map((d) => ({ ...Object.fromEntries(COLS.map((c) => [c, d[c] ?? null])), body: searchBody(d) }));
        const notes = part.filter((d) => d.headnotes).flatMap((d) => d.headnotes!.map((h) => ({ decision_id: d.id, ...h })));
        await service(sql, async (t) => {
          await t.unsafe(`
            insert into case_decisions (${COLS.join(", ")}, search, updated_at)
            select r.id, r.court::court_kind, r.seat, r.section, r.decision_type, r.number, r.year, r.published_on::date,
                   r.appeal_number, r.subject, r.outcome, r.source_url, r.dataset, r.full_text, r.ecli,
                   to_tsvector('simple', coalesce(r.body, '')), now()
            from jsonb_to_recordset(($1::text)::jsonb) as r(id text, court text, seat text, section text, decision_type text, number text,
              year int, published_on text, appeal_number text, subject text, outcome text, source_url text, dataset text,
              full_text text, ecli text, body text)
            on conflict (id) do update set ${COLS.filter((c) => c !== "id").map((c) => `${c} = excluded.${c}`).join(", ")},
              search = excluded.search, updated_at = now()`, [JSON.stringify(data)]);
          const withNotes = part.filter((d) => d.headnotes).map((d) => d.id);
          if (withNotes.length) {
            await t`delete from case_headnotes where decision_id = any(${withNotes})`;
            if (notes.length) await t.unsafe(`
              insert into case_headnotes (decision_id, number, title, text)
              select decision_id, number, title, text from jsonb_to_recordset(($1::text)::jsonb)
                as r(decision_id text, number text, title text, text text)
              on conflict do nothing`, [JSON.stringify(notes)]);
          }
        });
      }
      return rows.length;
    },

    /** Sostituisce gli articoli dei codici presenti in `rows`, in una sola transazione (chi legge non vede mai un codice a metà). */
    async replaceArticles(rows: LawArticle[], replace = true, batch = 500): Promise<number> {
      const codes = [...new Set(rows.map((r) => r.code))];
      await service(sql, async (t) => {
        if (replace) await t`delete from law_articles where code = any(${codes})`;
        for (let i = 0; i < rows.length; i += batch) {
          const data = rows.slice(i, i + batch).map((a) => ({ ...a, ...articleBody(a) }));
          await t.unsafe(`
            insert into law_articles (id, code, article, heading, path, text, url, nir_id, vigenza, search, updated_at)
            select r.id, r.code, r.article, r.heading, r.path, r.text, r.url, r.nir_id, r.vigenza,
                   setweight(to_tsvector('simple', coalesce(r.head, '')), 'A') || setweight(to_tsvector('simple', coalesce(r.body, '')), 'D'), now()
            from jsonb_to_recordset(($1::text)::jsonb) as r(id text, code text, article text, heading text, path text, text text,
              url text, nir_id text, vigenza text, head text, body text)
            on conflict (id) do update set heading = excluded.heading, path = excluded.path, text = excluded.text, url = excluded.url,
              nir_id = excluded.nir_id, vigenza = excluded.vigenza, search = excluded.search, updated_at = now()`, [JSON.stringify(data)]);
        }
      });
      return rows.length;
    },

    /** Come la ricerca dell'archivio locale (bm25): ogni parola pesa secondo quanto è rara negli articoli,
     *  così "truffa" conta più di "reato"; la rubrica (peso A) più del testo; normalizzazione per lunghezza. */
    async searchArticles(query: string, limit = 3): Promise<(LawArticle & { score: number })[]> {
      const t = articleTerms(query).map((x) => `${x}:*`);
      if (!t.length) return [];
      const rows = await service(sql, (tx) => tx.unsafe(`
        with n as (select count(*)::float8 as total from law_articles),
        words as (
          select q, ln(1 + n.total / (1 + (select count(*) from law_articles where search @@ to_tsquery('simple', q)))) as idf
          from unnest($1::text[]) as q, n
        )
        select a.id, a.code, a.article, a.heading, a.path, a.text, a.url, a.nir_id, a.vigenza,
               sum(w.idf * ts_rank('{0.4,0.4,0.4,1.0}', a.search, to_tsquery('simple', w.q), 1)) as score
        from law_articles a join words w on a.search @@ to_tsquery('simple', w.q)
        group by a.id order by score desc, a.id limit $2`, [t, limit]));
      return rows.map((r) => ({ ...(r as unknown as LawArticle), score: -Number(r.score) }));
    },

    async getArticles(ids: string[]): Promise<LawArticle[]> {
      if (!ids.length) return [];
      const rows = await service(sql, (t) => t`select id, code, article, heading, path, text, url, nir_id, vigenza from law_articles where id = any(${ids})`);
      return rows as unknown as LawArticle[];
    },

    async countArticles(): Promise<Record<CodeKey, number>> {
      const out = emptyCounts();
      for (const r of await service(sql, (t) => t`select code, count(*)::int as n from law_articles group by code`)) out[r.code as CodeKey] = Number(r.n);
      return out;
    },

    async logSync(source: string, started: string, added: number, note = "") {
      await service(sql, (t) => t`insert into case_sync_log (source, started_at, finished_at, added, note)
        values (${source}, ${started}, now(), ${added}, ${note})`);
    },

    async lastSyncs(limit = 5): Promise<SyncEntry[]> {
      const rows = await service(sql, (t) => t`select source, started_at, finished_at, added, note from case_sync_log order by id desc limit ${limit}`);
      return rows.map((r) => ({ source: r.source, started_at: new Date(r.started_at).toISOString(),
        finished_at: r.finished_at ? new Date(r.finished_at).toISOString() : null, added: r.added, note: r.note }));
    },
  };
}

export interface SyncEntry { source: string; started_at: string; finished_at: string | null; added: number; note: string }
