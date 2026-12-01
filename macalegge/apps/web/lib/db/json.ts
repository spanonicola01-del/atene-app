// Livello dati di prova: un file JSON su disco, un solo processo, senza utenti né regole di accesso.
// Si usa quando non c'è DATABASE_URL.
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { Playbook, ReviewRun } from "../review-types";
import { dataRoot, diskFiles } from "./files";
import type { Chat, ChunkRow, DocumentRow, Draft, Message, PageRow, Project, Repo } from "./types";

interface Db {
  projects: Project[]; documents: DocumentRow[]; pages: PageRow[]; chunks: ChunkRow[];
  chats: Chat[]; messages: Message[];
  playbooks?: Playbook[]; reviewRuns?: ReviewRun[]; drafts?: Draft[];
}

const dbFile = () => path.join(dataRoot(), "db.json");
const now = () => new Date().toISOString();

function empty(): Db {
  const t = now();
  return {
    projects: [{ id: "demo", name: "Pratica di prova", practice_area: "Locazioni", created_at: t, updated_at: t }],
    documents: [], pages: [], chunks: [], chats: [], messages: [], playbooks: [], reviewRuns: [], drafts: [],
  };
}

function read(): Db {
  const f = dbFile();
  return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")) as Db) : empty();
}

function mutate<T>(fn: (db: Db) => T): T {
  const db = read();
  const out = fn(db);
  fs.mkdirSync(dataRoot(), { recursive: true });
  const tmp = dbFile() + "." + process.pid + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, dbFile()); // scrittura atomica
  return out;
}

const byNewest = <T extends { created_at: string }>(a: T, b: T) => b.created_at.localeCompare(a.created_at);
const byUpdated = <T extends { updated_at: string }>(a: T, b: T) => b.updated_at.localeCompare(a.updated_at);

export const jsonRepo: Repo = {
  kind: "json",

  async listProjects() { return read().projects; },
  async getProject(id) { return read().projects.find((p) => p.id === id) ?? null; },
  async createProject({ name, practice_area }) {
    const t = now();
    const p: Project = { id: randomUUID(), name, practice_area, created_at: t, updated_at: t };
    mutate((db) => db.projects.push(p));
    return p;
  },

  async createDocument(input, bytes) {
    const id = randomUUID();
    const storage_path = `${input.project_id}/${id}`;
    await diskFiles.put(storage_path, bytes, input.mime_type);
    const t = now();
    const row: DocumentRow = { ...input, id, storage_path, status: "uploaded", error: null, page_count: null, created_at: t, updated_at: t };
    mutate((db) => db.documents.push(row));
    return row;
  },
  async listDocuments(projectId) { return read().documents.filter((d) => d.project_id === projectId).sort(byNewest); },
  async getDocument(id) { return read().documents.find((d) => d.id === id) ?? null; },
  async readDocumentBytes(d) { return diskFiles.get(d.storage_path); },
  async setDocumentStatus(id, status, extra = {}) {
    mutate((db) => {
      const d = db.documents.find((x) => x.id === id);
      if (d) Object.assign(d, { status, ...extra, updated_at: now() });
    });
  },
  async saveExtraction(documentId, pages, chunks) {
    mutate((db) => {
      db.pages = db.pages.filter((p) => p.document_id !== documentId).concat(pages.map((p) => ({ document_id: documentId, ...p })));
      db.chunks = db.chunks.filter((c) => c.document_id !== documentId)
        .concat(chunks.map((c) => ({ id: randomUUID(), document_id: documentId, ...c })));
    });
  },
  async getPages(documentId) { return read().pages.filter((p) => p.document_id === documentId).sort((a, b) => a.page - b.page); },
  async getProjectChunks(projectId, onlyDocs) {
    const db = read();
    const docs = new Map(db.documents.filter((d) => d.project_id === projectId && d.status === "ready"
      && (!onlyDocs?.length || onlyDocs.includes(d.id))).map((d) => [d.id, d]));
    // ordine di inserimento: documento per documento, passaggi in ordine (come in pg.ts)
    return db.chunks.filter((c) => docs.has(c.document_id)).map((c) => ({ ...c, document: docs.get(c.document_id)! }));
  },

  async createChat(projectId, title = "Nuova chat") {
    const t = now();
    const chat: Chat = { id: randomUUID(), project_id: projectId, title, created_at: t, updated_at: t };
    mutate((db) => db.chats.push(chat));
    return chat;
  },
  async getChat(id) { return read().chats.find((c) => c.id === id) ?? null; },
  async listChats(projectId) { return read().chats.filter((c) => c.project_id === projectId).sort(byUpdated); },
  async listMessages(chatId) {
    return read().messages.filter((m) => m.chat_id === chatId).sort((a, b) => a.created_at.localeCompare(b.created_at));
  },
  async findByIdempotency(chatId, key) { return read().messages.find((m) => m.chat_id === chatId && m.idempotency_key === key) ?? null; },
  async addMessage(m) {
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
  },

  async listPlaybooks() { return [...(read().playbooks ?? [])].sort(byUpdated); },
  async getPlaybook(id) { return (read().playbooks ?? []).find((p) => p.id === id) ?? null; },
  async createPlaybook(input) {
    const t = now();
    const pb: Playbook = { ...input, id: randomUUID(), created_at: t, updated_at: t };
    mutate((db) => { (db.playbooks ??= []).push(pb); });
    return pb;
  },
  async updatePlaybookIf(id, input, expectedUpdatedAt) {
    return mutate((db) => {
      const pb = (db.playbooks ?? []).find((p) => p.id === id);
      if (!pb) return { ok: false, reason: "not_found" } as const;
      if (pb.updated_at !== expectedUpdatedAt) return { ok: false, reason: "conflict", current: pb } as const;
      // la data deve cambiare anche se il salvataggio cade nello stesso millisecondo: è lei che rivela i conflitti
      const t = now();
      const next = t > pb.updated_at ? t : new Date(Date.parse(pb.updated_at) + 1).toISOString();
      Object.assign(pb, input, { updated_at: next });
      return { ok: true, playbook: pb } as const;
    });
  },

  async listRuns(projectId) { return (read().reviewRuns ?? []).filter((r) => r.project_id === projectId).sort(byNewest); },
  async getRun(id) { return (read().reviewRuns ?? []).find((r) => r.id === id) ?? null; },
  async createRun(input) {
    const run: ReviewRun = { ...input, id: randomUUID(), created_at: now() };
    mutate((db) => { (db.reviewRuns ??= []).push(run); });
    return run;
  },
  async updateRun(id, patch) {
    mutate((db) => {
      const r = (db.reviewRuns ?? []).find((x) => x.id === id);
      if (r) Object.assign(r, patch);
    });
  },

  async listDrafts(projectId) { return (read().drafts ?? []).filter((d) => d.project_id === projectId).sort(byUpdated); },
  async getDraft(id) { return (read().drafts ?? []).find((d) => d.id === id) ?? null; },
  async createDraft(d) {
    mutate((db) => { (db.drafts ??= []).push(d); });
    return d;
  },
  async withDraft(id, fn) {
    return mutate((db) => fn((db.drafts ?? []).find((d) => d.id === id) ?? null));
  },
};
