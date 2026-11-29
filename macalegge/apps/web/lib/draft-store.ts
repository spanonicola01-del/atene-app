// Bozze e versioni sul livello dati di prova. Regole come in architecture.md:
// un solo modificatore alla volta (blocco di 2 minuti), salvataggio con versione di partenza (409 se cambiata),
// ultime 20 versioni + punto di partenza + versioni fissate, "Pubblica" rende la versione leggibile dalla chat.
import { randomUUID } from "node:crypto";
import { chunkPages } from "@macalegge/shared";
import { htmlToText, sanitizeHtml } from "./docx";
import { createDocument, getDocument, mutate, read, saveExtraction, setDocumentStatus } from "./store";

export type VersionLabel = "starting_point" | "manual" | "autosave" | "restored" | "before_restore";
export interface DraftVersion { number: number; label: VersionLabel; html: string; pinned: boolean; created_at: string }
export interface Draft {
  id: string; project_id: string; name: string;
  current: number;              // numero della versione corrente
  published_version: number | null;
  published_document_id: string | null; // documento con il testo pubblicato (leggibile dalla chat)
  lock_holder: string | null; lock_expires_at: string | null;
  versions: DraftVersion[];
  created_at: string; updated_at: string;
}

export const LOCK_MS = 2 * 60 * 1000;
export const UNTITLED = "Bozza senza titolo";
export const KEEP_VERSIONS = 20;
const now = () => new Date().toISOString();

const all = () => read().drafts ?? [];
export const listDrafts = (projectId: string) =>
  all().filter((d) => d.project_id === projectId).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
export const getDraft = (id: string) => all().find((d) => d.id === id) ?? null;
export const currentHtml = (d: Draft) => d.versions.find((v) => v.number === d.current)?.html ?? "<p></p>";

export function publishState(d: Draft): "not_published" | "unpublished_changes" | "published" {
  if (d.published_version === null) return "not_published";
  return d.published_version === d.current ? "published" : "unpublished_changes";
}

export function createDraft(projectId: string, name: string, html: string): Draft {
  const t = now();
  const d: Draft = {
    id: randomUUID(), project_id: projectId, name: name.slice(0, 200) || UNTITLED,
    current: 1, published_version: null, published_document_id: null, lock_holder: null, lock_expires_at: null,
    versions: [{ number: 1, label: "starting_point", html: sanitizeHtml(html), pinned: false, created_at: t }],
    created_at: t, updated_at: t,
  };
  mutate((db) => { (db.drafts ??= []).push(d); });
  return d;
}

const lockedByOther = (d: Draft, session: string) =>
  !!d.lock_holder && d.lock_holder !== session && !!d.lock_expires_at && d.lock_expires_at > now();

export type LockResult = { ok: true; expires_at: string } | { ok: false; reason: "not_found" | "locked" };

/** Prende o rinnova il blocco. Chi lo tiene lo rinnova finché l'editor è aperto. */
export function acquireLock(id: string, session: string): LockResult {
  return mutate((db) => {
    const d = (db.drafts ?? []).find((x) => x.id === id);
    if (!d) return { ok: false, reason: "not_found" } as const;
    if (lockedByOther(d, session)) return { ok: false, reason: "locked" } as const;
    d.lock_holder = session;
    d.lock_expires_at = new Date(Date.now() + LOCK_MS).toISOString();
    return { ok: true, expires_at: d.lock_expires_at } as const;
  });
}

export function releaseLock(id: string, session: string) {
  mutate((db) => {
    const d = (db.drafts ?? []).find((x) => x.id === id);
    if (d && d.lock_holder === session) { d.lock_holder = null; d.lock_expires_at = null; }
  });
}

export type SaveResult =
  | { ok: true; draft: Draft }
  | { ok: false; reason: "not_found" | "locked" | "conflict" };

function pushVersion(d: Draft, html: string, label: VersionLabel) {
  const number = Math.max(...d.versions.map((v) => v.number)) + 1;
  d.versions.push({ number, label, html, pinned: false, created_at: now() });
  d.current = number;
  d.updated_at = now();
  prune(d);
}

/** Tiene il punto di partenza, le versioni fissate, la versione pubblicata e le ultime KEEP_VERSIONS. */
function prune(d: Draft) {
  const recent = new Set(d.versions.map((v) => v.number).sort((a, b) => b - a).slice(0, KEEP_VERSIONS));
  d.versions = d.versions.filter((v) => v.label === "starting_point" || v.pinned || v.number === d.published_version || recent.has(v.number));
}

export function saveDraft(id: string, session: string, html: string, baseVersion: number, label: "manual" | "autosave"): SaveResult {
  return mutate((db) => {
    const d = (db.drafts ?? []).find((x) => x.id === id);
    if (!d) return { ok: false, reason: "not_found" } as const;
    if (lockedByOther(d, session)) return { ok: false, reason: "locked" } as const;
    if (d.current !== baseVersion) return { ok: false, reason: "conflict" } as const;
    const clean = sanitizeHtml(html);
    // un salvataggio automatico identico all'ultimo non crea una versione
    if (label === "autosave" && clean === (d.versions.find((v) => v.number === d.current)?.html ?? "")) return { ok: true, draft: d } as const;
    pushVersion(d, clean, label);
    // una bozza senza titolo prende il nome dalla prima riga di testo
    if (d.name === UNTITLED) {
      const first = htmlToText(clean).split("\n").find((l) => l.trim())?.trim();
      if (first) d.name = first.length > 80 ? first.slice(0, 79) + "…" : first;
    }
    return { ok: true, draft: d } as const;
  });
}

/** Ripristina una versione: prima salva la corrente, così non si perde nulla. */
export function restoreVersion(id: string, session: string, number: number): SaveResult {
  return mutate((db) => {
    const d = (db.drafts ?? []).find((x) => x.id === id);
    if (!d) return { ok: false, reason: "not_found" } as const;
    if (lockedByOther(d, session)) return { ok: false, reason: "locked" } as const;
    const v = d.versions.find((x) => x.number === number);
    if (!v) return { ok: false, reason: "not_found" } as const;
    pushVersion(d, v.html, "restored");
    return { ok: true, draft: d } as const;
  });
}

export function setPinned(id: string, number: number, pinned: boolean) {
  return mutate((db) => {
    const v = (db.drafts ?? []).find((x) => x.id === id)?.versions.find((x) => x.number === number);
    if (v) v.pinned = pinned;
    return !!v;
  });
}

/** Rende la versione corrente quella che chat e ricerca leggono: testo estratto in un documento della pratica. */
export function publishDraft(id: string): Draft | null {
  const d = getDraft(id);
  if (!d) return null;
  const text = htmlToText(currentHtml(d));
  let docId = d.published_document_id;
  if (!docId || !getDocument(docId)) {
    const bytes = Buffer.from(text, "utf8");
    docId = createDocument({ project_id: d.project_id, name: `${d.name} (bozza pubblicata)`, mime_type: "text/plain", size_bytes: Math.max(1, bytes.length) }, bytes).id;
  }
  const pages = [{ page: 1, text }];
  const chunks = chunkPages(pages).map((c) => ({ ordinal: c.ordinal, page: c.page, char_start: c.start, char_end: c.end, text: c.text }));
  saveExtraction(docId, pages, chunks);
  setDocumentStatus(docId, "ready", { page_count: 1, error: null });
  return mutate((db) => {
    const x = (db.drafts ?? []).find((y) => y.id === id)!;
    x.published_version = x.current;
    x.published_document_id = docId;
    x.updated_at = now();
    return x;
  });
}

export function renameDraft(id: string, name: string) {
  mutate((db) => {
    const d = (db.drafts ?? []).find((x) => x.id === id);
    if (d) { d.name = name.slice(0, 200); d.updated_at = now(); }
  });
}
