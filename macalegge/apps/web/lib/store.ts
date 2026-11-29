// Livello dati di prova: JSON su disco in .data/, un solo processo.
// Stesse funzioni (e stessi nomi di campo dello schema) che avrà l'implementazione Supabase:
// le pagine e le route chiamano solo queste funzioni, mai il file direttamente.
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export type DocStatus = "uploaded" | "processing" | "ready" | "failed";

export interface Project { id: string; name: string; practice_area: string | null; created_at: string; updated_at: string }
export interface DocumentRow {
  id: string; project_id: string; name: string; mime_type: string; size_bytes: number;
  storage_path: string; status: DocStatus; error: string | null; page_count: number | null;
  created_at: string; updated_at: string;
}
export interface ChunkRow { id: string; document_id: string; ordinal: number; page: number; char_start: number; char_end: number; text: string }
export interface PageRow { document_id: string; page: number; text: string }
export interface Chat { id: string; project_id: string; title: string; created_at: string; updated_at: string }
/** Citazione di un passaggio di un documento della pratica. */
export interface Citation {
  number: number; used: boolean; kind: "document"; document_id: string; chunk_id: string;
  title: string; page: number; start: number; end: number; passage: string;
}
/** Citazione di una decisione pubblica (Corte costituzionale, giustizia amministrativa, giustizia sportiva). */
export interface CaseCitation {
  number: number; used: boolean; kind: "case_law" | "norm"; decision_id: string; // per le norme: id dell'atto o dell'articolo
  title: string; url: string | null; passage: string; date: string | null;
  /** false: il passaggio viene dai dati di riepilogo (oggetto, esito) o dal titolo dell'atto, il testo non è stato letto */
  full_text_read: boolean;
  /** numero della massima citata (Corte costituzionale) */
  headnote?: string;
}
export type ChatCitation = Citation | CaseCitation;
export interface Message {
  id: string; chat_id: string; role: "user" | "assistant"; content: string;
  status: "done" | "failed"; grounded: boolean; steps: string[]; citations: ChatCitation[];
  idempotency_key: string | null; created_at: string;
}

export interface Db {
  projects: Project[]; documents: DocumentRow[]; pages: PageRow[]; chunks: ChunkRow[];
  chats: Chat[]; messages: Message[];
  // Review (vedi review-store.ts); facoltativi per i file creati prima della tappa 2b
  playbooks?: import("./review-types").Playbook[];
  reviewRuns?: import("./review-types").ReviewRun[];
  drafts?: import("./draft-store").Draft[];
}

const ROOT = process.env.MACALEGGE_DATA_DIR ?? path.join(process.cwd(), ".data");
const DB_FILE = path.join(ROOT, "db.json");
export const UPLOADS = path.join(ROOT, "uploads");

const now = () => new Date().toISOString();

function empty(): Db {
  const t = now();
  return {
    projects: [{ id: "demo", name: "Pratica di prova", practice_area: "Locazioni", created_at: t, updated_at: t }],
    documents: [], pages: [], chunks: [], chats: [], messages: [], playbooks: [], reviewRuns: [], drafts: [],
  };
}

export function read(): Db {
  if (!fs.existsSync(DB_FILE)) return empty();
  return JSON.parse(fs.readFileSync(DB_FILE, "utf8")) as Db;
}

function write(db: Db) {
  fs.mkdirSync(ROOT, { recursive: true });
  const tmp = DB_FILE + "." + process.pid + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, DB_FILE); // scrittura atomica
}

export function mutate<T>(fn: (db: Db) => T): T {
  const db = read();
  const out = fn(db);
  write(db);
  return out;
}

// ---------------------------------------------------------------- progetti
export const listProjects = () => read().projects;
export const getProject = (id: string) => read().projects.find((p) => p.id === id) ?? null;

// ---------------------------------------------------------------- documenti
export function createDocument(input: Pick<DocumentRow, "project_id" | "name" | "mime_type" | "size_bytes">, bytes: Buffer): DocumentRow {
  const id = randomUUID();
  const storage_path = path.join(UPLOADS, id);
  fs.mkdirSync(UPLOADS, { recursive: true });
  fs.writeFileSync(storage_path, bytes);
  const t = now();
  const row: DocumentRow = { ...input, id, storage_path, status: "uploaded", error: null, page_count: null, created_at: t, updated_at: t };
  mutate((db) => db.documents.push(row));
  return row;
}

export const listDocuments = (projectId: string) =>
  read().documents.filter((d) => d.project_id === projectId).sort((a, b) => b.created_at.localeCompare(a.created_at));
export const getDocument = (id: string) => read().documents.find((d) => d.id === id) ?? null;
export const readDocumentBytes = (d: DocumentRow) => fs.readFileSync(d.storage_path);

export function setDocumentStatus(id: string, status: DocStatus, extra: Partial<Pick<DocumentRow, "error" | "page_count">> = {}) {
  mutate((db) => {
    const d = db.documents.find((x) => x.id === id);
    if (d) Object.assign(d, { status, ...extra, updated_at: now() });
  });
}

export function saveExtraction(documentId: string, pages: { page: number; text: string }[], chunks: Omit<ChunkRow, "id" | "document_id">[]) {
  mutate((db) => {
    db.pages = db.pages.filter((p) => p.document_id !== documentId).concat(pages.map((p) => ({ document_id: documentId, ...p })));
    db.chunks = db.chunks.filter((c) => c.document_id !== documentId)
      .concat(chunks.map((c) => ({ id: randomUUID(), document_id: documentId, ...c })));
  });
}

export const getPages = (documentId: string) =>
  read().pages.filter((p) => p.document_id === documentId).sort((a, b) => a.page - b.page);

/** Passaggi dei documenti pronti del progetto (o solo di quelli indicati). */
export function getProjectChunks(projectId: string, onlyDocs?: string[]) {
  const db = read();
  const docs = new Map(db.documents.filter((d) => d.project_id === projectId && d.status === "ready"
    && (!onlyDocs?.length || onlyDocs.includes(d.id))).map((d) => [d.id, d]));
  return db.chunks.filter((c) => docs.has(c.document_id)).map((c) => ({ ...c, document: docs.get(c.document_id)! }));
}

// ---------------------------------------------------------------- chat
export function createChat(projectId: string, title = "Nuova chat"): Chat {
  const t = now();
  const chat = { id: randomUUID(), project_id: projectId, title, created_at: t, updated_at: t };
  mutate((db) => db.chats.push(chat));
  return chat;
}
export const getChat = (id: string) => read().chats.find((c) => c.id === id) ?? null;
export const listChats = (projectId: string) =>
  read().chats.filter((c) => c.project_id === projectId).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
export const listMessages = (chatId: string) =>
  read().messages.filter((m) => m.chat_id === chatId).sort((a, b) => a.created_at.localeCompare(b.created_at));

export function findByIdempotency(chatId: string, key: string) {
  return read().messages.find((m) => m.chat_id === chatId && m.idempotency_key === key) ?? null;
}

export function addMessage(m: Omit<Message, "id" | "created_at">): Message {
  const row: Message = { ...m, id: randomUUID(), created_at: now() };
  mutate((db) => {
    db.messages.push(row);
    const chat = db.chats.find((c) => c.id === m.chat_id);
    if (chat) {
      chat.updated_at = row.created_at;
      if (chat.title === "Nuova chat" && m.role === "user") chat.title = m.content.slice(0, 60);
    }
  });
  return row;
}
