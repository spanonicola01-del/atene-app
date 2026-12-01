// Livello dati su Postgres (Supabase). Ogni operazione è una transazione che dichiara chi la fa
// (request.jwt.claims, come fa Supabase) e assume il ruolo "authenticated": così valgono le regole di accesso (RLS).
// I lavori in background (elaborazione dei documenti, Review) usano il ruolo di servizio.
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import type { Playbook, ReviewRun } from "../review-types";
import { fileStore, type FileStore } from "./files";
import { NoFirm, type Chat, type DocumentRow, type Draft, type DraftVersion, type Message, type Project, type Repo } from "./types";

type Tx = postgres.TransactionSql;
type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const g = globalThis as { __macaleggeSql?: postgres.Sql };

/** Pura: descrive il collegamento senza rivelare la password (per il log all'avvio e per capire gli errori). */
export function describeConnection(url: string): string {
  const m = /^postgres(?:ql)?:\/\/([^:@/]*)(?::([^@]*))?@([^:/?]+)(?::(\d+))?\/([^?]*)/.exec(url.trim());
  if (!m) return "indirizzo del database non leggibile (deve iniziare con postgresql:// e contenere @)";
  const [, user, rawPass = "", host, port = "5432", db] = m;
  let pass = rawPass;
  try { pass = decodeURIComponent(rawPass); } catch { /* resta com'è */ }
  const notes: string[] = [];
  if (!pass) notes.push("PASSWORD MANCANTE");
  if (/^\[YOUR-/.test(pass)) notes.push("il segnaposto non è stato sostituito: manca DATABASE_PASSWORD");
  if (/^sb_(publishable|secret)_/.test(pass)) notes.push("la password sembra una CHIAVE API (sb_…), non la password del database");
  if (/\s/.test(pass)) notes.push("la password contiene spazi");
  return `utente=${user} server=${host} porta=${port} database=${db} password=${pass.length} caratteri` +
    (notes.length ? ` · ATTENZIONE: ${notes.join("; ")}` : "");
}

function client(url: string): postgres.Sql {
  if (!g.__macaleggeSql) console.log("collegamento al database:", describeConnection(url));
  // una sola connessione condivisa (anche tra i ricaricamenti in sviluppo); prepare:false per il pooler di Supabase
  // connessione cifrata verso il database online; senza cifratura solo per il database su questo computer
  return (g.__macaleggeSql ??= postgres(url, {
    prepare: false, max: 5, idle_timeout: 20, onnotice: () => {}, ssl: isLocalDatabase(url) ? false : "require",
  }));
}

/** La connessione condivisa, per chi lavora su tabelle fuori dal Repo (archivio della giurisprudenza). */
export const sharedSql = (url: string) => client(url);

export function isLocalDatabase(url: string): boolean {
  try {
    const u = new URL(url);
    const host = u.hostname || u.searchParams.get("host") || "";
    return host === "" || host.startsWith("/") || ["localhost", "127.0.0.1", "[::1]", "::1"].includes(host);
  } catch { return false; }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (s: string) => UUID.test(s);
const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : d == null ? null : String(d));
const isoNN = (d: unknown) => iso(d) ?? "";

const project = (r: Row): Project => ({ id: r.id, name: r.name, practice_area: r.practice_area, created_at: isoNN(r.created_at), updated_at: isoNN(r.updated_at) });
const doc = (r: Row): DocumentRow => ({
  id: r.id, project_id: r.project_id, name: r.name, mime_type: r.mime_type, size_bytes: Number(r.size_bytes),
  storage_path: r.storage_path, status: r.status, error: r.error, page_count: r.page_count,
  created_at: isoNN(r.created_at), updated_at: isoNN(r.updated_at),
});
const chat = (r: Row): Chat => ({ id: r.id, project_id: r.project_id, title: r.title, created_at: isoNN(r.created_at), updated_at: isoNN(r.updated_at) });
const message = (r: Row): Message => ({
  id: r.id, chat_id: r.chat_id, role: r.role, content: r.content, status: r.status, grounded: r.grounded,
  steps: r.steps ?? [], citations: r.citations ?? [], idempotency_key: r.idempotency_key, created_at: isoNN(r.created_at),
});
const playbook = (r: Row): Playbook => ({
  id: r.id, name: r.name, description: r.description, practice_area: r.practice_area, topics: r.topics ?? [],
  created_at: isoNN(r.created_at), updated_at: isoNN(r.updated_at),
});
const run = (r: Row): ReviewRun => ({
  id: r.id, project_id: r.project_id, playbook_id: r.playbook_id, playbook_snapshot: r.playbook_snapshot,
  document_ids: r.document_ids ?? [], status: r.status, judge: r.judge, error: r.error, results: r.results ?? [],
  created_at: isoNN(r.created_at), finished_at: iso(r.finished_at),
});
const version = (r: Row): DraftVersion => ({ number: r.number, label: r.label, html: r.html, pinned: r.pinned, created_at: isoNN(r.created_at) });
const draft = (r: Row, versions: DraftVersion[]): Draft => ({
  id: r.id, project_id: r.project_id, name: r.name, current: r.current_version, published_version: r.published_version,
  published_document_id: r.published_document_id, lock_holder: r.lock_session, lock_expires_at: iso(r.lock_expires_at),
  versions, created_at: isoNN(r.created_at), updated_at: isoNN(r.updated_at),
});

const DOC_COLS = "id, project_id, name, mime_type, size_bytes, storage_path, status, error, page_count, created_at, updated_at";
const RUN_COLS = "id, project_id, playbook_id, playbook_snapshot, document_ids, status, judge, error, results, created_at, finished_at";
const DRAFT_COLS = "id, project_id, name, current_version, published_version, published_document_id, lock_session, lock_expires_at, created_at, updated_at";

/**
 * uid: l'utente collegato (null per il ruolo di servizio).
 * Le query sono scritte senza filtri per utente o studio: li applicano le regole del database.
 */
export function pgRepo(url: string, who: { uid: string } | "service", files: FileStore = fileStore(isLocalDatabase(url))): Repo {
  const sql = client(url);
  const uid = who === "service" ? null : who.uid;
  const role = who === "service" ? "service_role" : "authenticated";
  const tx = <T>(fn: (t: Tx) => Promise<T>): Promise<T> =>
    sql.begin(async (t) => {
      await t`select set_config('request.jwt.claims', ${JSON.stringify({ sub: uid, role })}, true)`;
      await t.unsafe(`set local role ${role}`);
      return fn(t);
    }) as Promise<T>;
  const first = <T>(rows: Row[], map: (r: Row) => T) => (rows[0] ? map(rows[0]) : null);
  const myTeam = async (t: Tx) => {
    const [{ team }] = await t`select my_team() as team`;
    if (!team) throw new NoFirm();
    return team as string;
  };

  async function loadDraft(t: Tx, id: string, lock: boolean): Promise<Draft | null> {
    const rows = lock
      ? await t.unsafe(`select ${DRAFT_COLS} from drafts where id = $1 for update`, [id])
      : await t.unsafe(`select ${DRAFT_COLS} from drafts where id = $1`, [id]);
    if (!rows[0]) return null;
    const vs = await t`select number, label, html, pinned, created_at from draft_versions where draft_id = ${id} order by number`;
    return draft(rows[0], vs.map(version));
  }

  return {
    kind: "pg",

    listProjects: () => tx(async (t) => (await t`select * from projects where archived_at is null order by updated_at desc`).map(project)),
    getProject: async (id) => (isUuid(id) ? tx(async (t) => first(await t`select * from projects where id = ${id}`, project)) : null),
    createProject: ({ name, practice_area, shared }) => tx(async (t) => {
      const team = await myTeam(t);
      // niente "returning": la regola di lettura (project_level) non vede ancora la riga dentro la stessa istruzione
      const id = randomUUID();
      await t`insert into projects (id, team_id, owner_id, name, practice_area, visibility)
        values (${id}, ${team}, ${uid}, ${name}, ${practice_area}, ${shared ? "team" : "private"})`;
      const [r] = await t`select * from projects where id = ${id}`;
      return project(r);
    }),

    createDocument: (input, bytes) => tx(async (t) => {
      const id = randomUUID();
      const key = `${input.project_id}/${id}`;
      const [r] = await t.unsafe(`insert into documents (id, project_id, owner_id, name, mime_type, size_bytes, storage_path)
        values ($1, $2, $3, $4, $5, $6, $7) returning ${DOC_COLS}`, [id, input.project_id, uid, input.name, input.mime_type, input.size_bytes, key]);
      await files.put(key, bytes, input.mime_type); // se il file non si salva, la riga non viene creata
      return doc(r);
    }),
    listDocuments: async (projectId) => (isUuid(projectId)
      ? tx(async (t) => (await t.unsafe(`select ${DOC_COLS} from documents where project_id = $1 order by created_at desc`, [projectId])).map(doc))
      : []),
    getDocument: async (id) => (isUuid(id) ? tx(async (t) => first(await t.unsafe(`select ${DOC_COLS} from documents where id = $1`, [id]), doc)) : null),
    readDocumentBytes: (d) => files.get(d.storage_path),
    setDocumentStatus: (id, status, extra = {}) => tx(async (t) => {
      await t`update documents set ${t({ status, ...extra })} where id = ${id}`;
    }),
    saveExtraction: (documentId, pages, chunks) => tx(async (t) => {
      await t`delete from document_pages where document_id = ${documentId}`;
      await t`delete from document_chunks where document_id = ${documentId}`;
      if (pages.length) await t`insert into document_pages ${t(pages.map((p) => ({ document_id: documentId, page: p.page, text: p.text })))}`;
      for (let i = 0; i < chunks.length; i += 500) {
        const part = chunks.slice(i, i + 500).map((c) => ({ document_id: documentId, ...c }));
        await t`insert into document_chunks ${t(part, "document_id", "ordinal", "page", "char_start", "char_end", "text")}`;
      }
    }),
    getPages: async (documentId) => (isUuid(documentId)
      ? tx(async (t) => (await t`select document_id, page, text from document_pages where document_id = ${documentId} order by page`)
        .map((r) => ({ document_id: r.document_id, page: r.page, text: r.text })))
      : []),
    getProjectChunks: async (projectId, onlyDocs) => {
      if (!isUuid(projectId)) return [];
      const only = (onlyDocs ?? []).filter(isUuid);
      return tx(async (t) => {
        const docs = (await t.unsafe(`select ${DOC_COLS} from documents where project_id = $1 and status = 'ready'
          and ($2::uuid[] = '{}' or id = any($2::uuid[])) order by created_at`, [projectId, only])).map(doc);
        if (!docs.length) return [];
        const byId = new Map(docs.map((d) => [d.id, d]));
        const order = new Map(docs.map((d, i) => [d.id, i]));
        const rows = await t`select id, document_id, ordinal, page, char_start, char_end, text from document_chunks
          where document_id = any(${docs.map((d) => d.id)}::uuid[])`;
        return rows
          .map((c) => ({ id: c.id, document_id: c.document_id, ordinal: c.ordinal, page: c.page, char_start: c.char_start, char_end: c.char_end, text: c.text, document: byId.get(c.document_id)! }))
          .sort((a, b) => order.get(a.document_id)! - order.get(b.document_id)! || a.ordinal - b.ordinal);
      });
    },

    createChat: (projectId, title = "Nuova chat") => tx(async (t) => {
      const [r] = await t`insert into chats (project_id, owner_id, title) values (${projectId}, ${uid}, ${title}) returning *`;
      return chat(r);
    }),
    getChat: async (id) => (isUuid(id) ? tx(async (t) => first(await t`select * from chats where id = ${id}`, chat)) : null),
    listChats: async (projectId) => (isUuid(projectId)
      ? tx(async (t) => (await t`select * from chats where project_id = ${projectId} and archived_at is null order by updated_at desc`).map(chat))
      : []),
    listMessages: async (chatId) => (isUuid(chatId)
      ? tx(async (t) => (await t`select * from messages where chat_id = ${chatId} order by created_at, id`).map(message))
      : []),
    findByIdempotency: async (chatId, key) => (isUuid(chatId)
      ? tx(async (t) => first(await t`select * from messages where chat_id = ${chatId} and idempotency_key = ${key}`, message))
      : null),
    addMessage: (m) => tx(async (t) => {
      const [r] = await t`insert into messages (chat_id, role, content, status, grounded, steps, citations, idempotency_key)
        values (${m.chat_id}, ${m.role}, ${m.content}, ${m.status}, ${m.grounded}, ${t.json(m.steps)}, ${t.json(m.citations as never)}, ${m.idempotency_key})
        returning *`;
      await t`update chats set title = case when title = 'Nuova chat' and ${m.role} = 'user' then left(${m.content}, 60) else title end
        where id = ${m.chat_id}`;
      return message(r);
    }),

    listPlaybooks: () => tx(async (t) => (await t`select * from playbooks order by updated_at desc`).map(playbook)),
    getPlaybook: async (id) => (isUuid(id) ? tx(async (t) => first(await t`select * from playbooks where id = ${id}`, playbook)) : null),
    createPlaybook: (input) => tx(async (t) => {
      const team = await myTeam(t);
      const [r] = await t`insert into playbooks (team_id, owner_id, name, description, practice_area, topics)
        values (${team}, ${uid}, ${input.name}, ${input.description}, ${input.practice_area}, ${t.json(input.topics as never)}) returning *`;
      return playbook(r);
    }),
    updatePlaybookIf: async (id, input, expectedUpdatedAt) => {
      if (!isUuid(id)) return { ok: false, reason: "not_found" };
      return tx(async (t) => {
        // le date arrivano al client al millesimo di secondo: il confronto si fa con la stessa precisione
        const [r] = await t`update playbooks set name = ${input.name}, description = ${input.description},
            practice_area = ${input.practice_area}, topics = ${t.json(input.topics as never)}
          where id = ${id} and date_trunc('milliseconds', updated_at) = ${expectedUpdatedAt}::timestamptz returning *`;
        if (r) return { ok: true, playbook: playbook(r) } as const;
        const current = first(await t`select * from playbooks where id = ${id}`, playbook);
        if (!current) return { ok: false, reason: "not_found" } as const;
        // visibile ma non aggiornato: o è cambiato nel frattempo, o non è di questa persona
        return current.updated_at === new Date(expectedUpdatedAt).toISOString()
          ? ({ ok: false, reason: "not_found" } as const)
          : ({ ok: false, reason: "conflict", current } as const);
      });
    },

    listRuns: async (projectId) => (isUuid(projectId)
      ? tx(async (t) => (await t.unsafe(`select ${RUN_COLS} from review_runs where project_id = $1 order by created_at desc`, [projectId])).map(run))
      : []),
    getRun: async (id) => (isUuid(id) ? tx(async (t) => first(await t.unsafe(`select ${RUN_COLS} from review_runs where id = $1`, [id]), run)) : null),
    createRun: (input) => tx(async (t) => {
      const [r] = await t.unsafe(`insert into review_runs (project_id, playbook_id, playbook_snapshot, author_id, document_ids, status, judge, error, results)
        values ($1, $2, $3, $4, $5::uuid[], $6, $7, $8, $9) returning ${RUN_COLS}`,
      [input.project_id, input.playbook_id, t.json(input.playbook_snapshot as never) as never, uid, input.document_ids, input.status, input.judge, input.error,
        t.json(input.results as never) as never]);
      return run(r);
    }),
    updateRun: (id, patch) => tx(async (t) => {
      const set: Row = { ...patch };
      if (patch.results) set.results = t.json(patch.results as never);
      await t`update review_runs set ${t(set)} where id = ${id}`;
    }),

    listDrafts: async (projectId) => {
      if (!isUuid(projectId)) return [];
      return tx(async (t) => {
        const rows = await t.unsafe(`select ${DRAFT_COLS} from drafts where project_id = $1 order by updated_at desc`, [projectId]);
        if (!rows.length) return [];
        const vs = await t`select draft_id, number, label, html, pinned, created_at from draft_versions
          where draft_id = any(${rows.map((r) => r.id)}::uuid[]) order by number`;
        return rows.map((r) => draft(r, vs.filter((v) => v.draft_id === r.id).map(version)));
      });
    },
    getDraft: async (id) => (isUuid(id) ? tx((t) => loadDraft(t, id, false)) : null),
    createDraft: (d) => tx(async (t) => {
      await t`insert into drafts (id, project_id, owner_id, name, current_version, published_version, published_document_id, created_at, updated_at)
        values (${d.id}, ${d.project_id}, ${uid}, ${d.name}, ${d.current}, ${d.published_version}, ${d.published_document_id}, ${d.created_at}, ${d.updated_at})`;
      for (const v of d.versions) {
        await t`insert into draft_versions (draft_id, number, label, author_id, html, pinned, created_at)
          values (${d.id}, ${v.number}, ${v.label}, ${uid}, ${v.html}, ${v.pinned}, ${v.created_at})`;
      }
      return (await loadDraft(t, d.id, false))!;
    }),
    withDraft: async (id, fn) => {
      if (!isUuid(id)) return fn(null);
      return tx(async (t) => {
        const d = await loadDraft(t, id, true);
        if (!d) return fn(null);
        // copia, non riferimenti: fn modifica le versioni sul posto (per esempio "fissa")
        const before = new Map(d.versions.map((v) => [v.number, { ...v }]));
        const out = fn(d);
        await t`update drafts set name = ${d.name}, current_version = ${d.current}, published_version = ${d.published_version},
            published_document_id = ${d.published_document_id}, lock_session = ${d.lock_holder}, lock_expires_at = ${d.lock_expires_at},
            updated_at = ${d.updated_at}
          where id = ${id}`;
        const after = new Map(d.versions.map((v) => [v.number, v]));
        const removed = [...before.keys()].filter((n) => !after.has(n));
        if (removed.length) await t`delete from draft_versions where draft_id = ${id} and number = any(${removed}::int[])`;
        for (const v of d.versions) {
          const old = before.get(v.number);
          if (!old) {
            await t`insert into draft_versions (draft_id, number, label, author_id, html, pinned, created_at)
              values (${id}, ${v.number}, ${v.label}, ${uid}, ${v.html}, ${v.pinned}, ${v.created_at})`;
          } else if (old.pinned !== v.pinned) {
            await t`update draft_versions set pinned = ${v.pinned} where draft_id = ${id} and number = ${v.number}`;
          }
        }
        return out;
      });
    },
  };
}
