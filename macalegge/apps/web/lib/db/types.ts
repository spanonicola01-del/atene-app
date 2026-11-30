// Forme dei dati e interfaccia unica del livello dati. Due implementazioni: file JSON di prova (json.ts)
// e Postgres/Supabase con le regole di accesso (pg.ts). Pagine e route non sanno quale stanno usando.
import type { Playbook, PlaybookInputT, ReviewRun } from "../review-types";

export type DocStatus = "uploaded" | "processing" | "ready" | "failed";

export interface Project { id: string; name: string; practice_area: string | null; created_at: string; updated_at: string }
export interface DocumentRow {
  id: string; project_id: string; name: string; mime_type: string; size_bytes: number;
  storage_path: string; status: DocStatus; error: string | null; page_count: number | null;
  created_at: string; updated_at: string;
}
export interface ChunkRow { id: string; document_id: string; ordinal: number; page: number; char_start: number; char_end: number; text: string }
export interface PageRow { document_id: string; page: number; text: string }
export type ProjectChunk = ChunkRow & { document: DocumentRow };
export interface Chat { id: string; project_id: string; title: string; created_at: string; updated_at: string }
/** Citazione di un passaggio di un documento della pratica. */
export interface Citation {
  number: number; used: boolean; kind: "document"; document_id: string; chunk_id: string;
  title: string; page: number; start: number; end: number; passage: string;
}
/** Citazione di una decisione pubblica o di una norma. */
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

export type VersionLabel = "starting_point" | "manual" | "autosave" | "restored" | "before_restore";
export interface DraftVersion { number: number; label: VersionLabel; html: string; pinned: boolean; created_at: string }
export interface Draft {
  id: string; project_id: string; name: string;
  current: number;              // numero della versione corrente
  published_version: number | null;
  published_document_id: string | null; // documento con il testo pubblicato (leggibile dalla chat)
  lock_holder: string | null; lock_expires_at: string | null; // scheda dell'editor che sta modificando
  versions: DraftVersion[];
  created_at: string; updated_at: string;
}

export type PlaybookSave = { ok: true; playbook: Playbook } | { ok: false; reason: "not_found" | "conflict"; current?: Playbook };
export type NewRun = Omit<ReviewRun, "id" | "created_at">;

export interface Repo {
  readonly kind: "json" | "pg";

  listProjects(): Promise<Project[]>;
  getProject(id: string): Promise<Project | null>;
  createProject(input: { name: string; practice_area: string | null; shared: boolean }): Promise<Project>;

  createDocument(input: Pick<DocumentRow, "project_id" | "name" | "mime_type" | "size_bytes">, bytes: Buffer): Promise<DocumentRow>;
  listDocuments(projectId: string): Promise<DocumentRow[]>;
  getDocument(id: string): Promise<DocumentRow | null>;
  readDocumentBytes(d: DocumentRow): Promise<Buffer>;
  setDocumentStatus(id: string, status: DocStatus, extra?: Partial<Pick<DocumentRow, "error" | "page_count">>): Promise<void>;
  saveExtraction(documentId: string, pages: { page: number; text: string }[], chunks: Omit<ChunkRow, "id" | "document_id">[]): Promise<void>;
  getPages(documentId: string): Promise<PageRow[]>;
  /** Passaggi dei documenti pronti del progetto (o solo di quelli indicati). */
  getProjectChunks(projectId: string, onlyDocs?: string[]): Promise<ProjectChunk[]>;

  createChat(projectId: string, title?: string): Promise<Chat>;
  getChat(id: string): Promise<Chat | null>;
  listChats(projectId: string): Promise<Chat[]>;
  listMessages(chatId: string): Promise<Message[]>;
  findByIdempotency(chatId: string, key: string): Promise<Message | null>;
  addMessage(m: Omit<Message, "id" | "created_at">): Promise<Message>;

  listPlaybooks(): Promise<Playbook[]>;
  getPlaybook(id: string): Promise<Playbook | null>;
  createPlaybook(input: PlaybookInputT): Promise<Playbook>;
  /** Salva l'intero albero solo se nessuno l'ha cambiato dopo `expectedUpdatedAt`. */
  updatePlaybookIf(id: string, input: PlaybookInputT, expectedUpdatedAt: string): Promise<PlaybookSave>;

  listRuns(projectId: string): Promise<ReviewRun[]>;
  getRun(id: string): Promise<ReviewRun | null>;
  createRun(run: NewRun): Promise<ReviewRun>;
  updateRun(id: string, patch: Partial<Pick<ReviewRun, "status" | "results" | "error" | "finished_at">>): Promise<void>;

  listDrafts(projectId: string): Promise<Draft[]>;
  getDraft(id: string): Promise<Draft | null>;
  createDraft(d: Draft): Promise<Draft>;
  /** Legge la bozza bloccandola, applica `fn` (che la modifica sul posto) e salva le differenze. null se non c'è. */
  withDraft<T>(id: string, fn: (d: Draft | null) => T): Promise<T>;
}

export class NotSignedIn extends Error { constructor() { super("Accesso richiesto"); } }
export class NoFirm extends Error { constructor() { super("L'account non fa parte di nessuno studio"); } }
