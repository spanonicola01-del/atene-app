// Funzioni dati usate da pagine e route. Passano dal livello dati di chi fa la richiesta (lib/db):
// file JSON di prova oppure Postgres con le regole di accesso. Le forme dei dati sono in lib/db/types.ts.
import { repo } from "./db";
import type { DocStatus, DocumentRow, Message } from "./db/types";

export type {
  CaseCitation, Chat, ChatCitation, ChunkRow, Citation, DocStatus, DocumentRow, Message, PageRow, Project, ProjectChunk,
} from "./db/types";

export const listProjects = async () => (await repo()).listProjects();
export const getProject = async (id: string) => (await repo()).getProject(id);
export const createProject = async (input: { name: string; practice_area: string | null; shared: boolean }) => (await repo()).createProject(input);

export const createDocument = async (input: Pick<DocumentRow, "project_id" | "name" | "mime_type" | "size_bytes">, bytes: Buffer) =>
  (await repo()).createDocument(input, bytes);
export const listDocuments = async (projectId: string) => (await repo()).listDocuments(projectId);
export const getDocument = async (id: string) => (await repo()).getDocument(id);
export const readDocumentBytes = async (d: DocumentRow) => (await repo()).readDocumentBytes(d);
export const getPages = async (documentId: string) => (await repo()).getPages(documentId);
export const getProjectChunks = async (projectId: string, onlyDocs?: string[]) => (await repo()).getProjectChunks(projectId, onlyDocs);
export const setDocumentStatus = async (id: string, status: DocStatus) => (await repo()).setDocumentStatus(id, status);

export const createChat = async (projectId: string, title?: string) => (await repo()).createChat(projectId, title);
export const getChat = async (id: string) => (await repo()).getChat(id);
export const listChats = async (projectId: string) => (await repo()).listChats(projectId);
export const listMessages = async (chatId: string) => (await repo()).listMessages(chatId);
export const findByIdempotency = async (chatId: string, key: string) => (await repo()).findByIdempotency(chatId, key);
export const addMessage = async (m: Omit<Message, "id" | "created_at">) => (await repo()).addMessage(m);
