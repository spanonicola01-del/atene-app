// Bozze e versioni. Regole come in architecture.md:
// un solo modificatore alla volta (blocco di 2 minuti), salvataggio con versione di partenza (409 se cambiata),
// ultime 20 versioni + punto di partenza + versioni fissate, "Pubblica" rende la versione leggibile dalla chat.
// Ogni modifica passa da withDraft: la bozza si legge bloccata, si cambia, si salvano le differenze.
import { randomUUID } from "node:crypto";
import { chunkPages } from "@macalegge/shared";
import { repo, serviceRepo, type Draft, type VersionLabel } from "./db";
import { htmlToText, sanitizeHtml } from "./docx";

export type { Draft, DraftVersion, VersionLabel } from "./db";

export const LOCK_MS = 2 * 60 * 1000;
export const UNTITLED = "Bozza senza titolo";
export const KEEP_VERSIONS = 20;
const now = () => new Date().toISOString();

export const listDrafts = async (projectId: string) => (await repo()).listDrafts(projectId);
export const getDraft = async (id: string) => (await repo()).getDraft(id);
export const currentHtml = (d: Draft) => d.versions.find((v) => v.number === d.current)?.html ?? "<p></p>";

export function publishState(d: Draft): "not_published" | "unpublished_changes" | "published" {
  if (d.published_version === null) return "not_published";
  return d.published_version === d.current ? "published" : "unpublished_changes";
}

export async function createDraft(projectId: string, name: string, html: string): Promise<Draft> {
  const t = now();
  return (await repo()).createDraft({
    id: randomUUID(), project_id: projectId, name: name.slice(0, 200) || UNTITLED,
    current: 1, published_version: null, published_document_id: null, lock_holder: null, lock_expires_at: null,
    versions: [{ number: 1, label: "starting_point", html: sanitizeHtml(html), pinned: false, created_at: t }],
    created_at: t, updated_at: t,
  });
}

const lockedByOther = (d: Draft, session: string) =>
  !!d.lock_holder && d.lock_holder !== session && !!d.lock_expires_at && d.lock_expires_at > now();

export type LockResult = { ok: true; expires_at: string } | { ok: false; reason: "not_found" | "locked" };

/** Prende o rinnova il blocco. Chi lo tiene lo rinnova finché l'editor è aperto. */
export async function acquireLock(id: string, session: string): Promise<LockResult> {
  return (await repo()).withDraft(id, (d): LockResult => {
    if (!d) return { ok: false, reason: "not_found" };
    if (lockedByOther(d, session)) return { ok: false, reason: "locked" };
    d.lock_holder = session;
    d.lock_expires_at = new Date(Date.now() + LOCK_MS).toISOString();
    return { ok: true, expires_at: d.lock_expires_at };
  });
}

export async function releaseLock(id: string, session: string): Promise<void> {
  await (await repo()).withDraft(id, (d) => {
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

export async function saveDraft(id: string, session: string, html: string, baseVersion: number, label: "manual" | "autosave"): Promise<SaveResult> {
  return (await repo()).withDraft(id, (d): SaveResult => {
    if (!d) return { ok: false, reason: "not_found" };
    if (lockedByOther(d, session)) return { ok: false, reason: "locked" };
    if (d.current !== baseVersion) return { ok: false, reason: "conflict" };
    const clean = sanitizeHtml(html);
    // un salvataggio automatico identico all'ultimo non crea una versione
    if (label === "autosave" && clean === (d.versions.find((v) => v.number === d.current)?.html ?? "")) return { ok: true, draft: d };
    pushVersion(d, clean, label);
    // una bozza senza titolo prende il nome dalla prima riga di testo
    if (d.name === UNTITLED) {
      const first = htmlToText(clean).split("\n").find((l) => l.trim())?.trim();
      if (first) d.name = first.length > 80 ? first.slice(0, 79) + "…" : first;
    }
    return { ok: true, draft: d };
  });
}

/** Ripristina una versione: prima salva la corrente, così non si perde nulla. */
export async function restoreVersion(id: string, session: string, number: number): Promise<SaveResult> {
  return (await repo()).withDraft(id, (d): SaveResult => {
    if (!d) return { ok: false, reason: "not_found" };
    if (lockedByOther(d, session)) return { ok: false, reason: "locked" };
    const v = d.versions.find((x) => x.number === number);
    if (!v) return { ok: false, reason: "not_found" };
    pushVersion(d, v.html, "restored");
    return { ok: true, draft: d };
  });
}

export async function setPinned(id: string, number: number, pinned: boolean): Promise<boolean> {
  return (await repo()).withDraft(id, (d) => {
    const v = d?.versions.find((x) => x.number === number);
    if (v) v.pinned = pinned;
    return !!v;
  });
}

/** Rende la versione corrente quella che chat e ricerca leggono: testo estratto in un documento della pratica. */
export async function publishDraft(id: string): Promise<Draft | null> {
  const db = await repo();
  const d = await db.getDraft(id);
  if (!d) return null;
  const text = htmlToText(currentHtml(d));
  let docId = d.published_document_id;
  if (!docId || !(await db.getDocument(docId))) {
    const bytes = Buffer.from(text, "utf8");
    // creato con la sessione della persona: le regole di accesso verificano che possa scrivere nella pratica
    docId = (await db.createDocument({ project_id: d.project_id, name: `${d.name} (bozza pubblicata)`, mime_type: "text/plain", size_bytes: Math.max(1, bytes.length) }, bytes)).id;
  }
  const published = await db.withDraft(id, (x) => {
    if (!x) return null;
    x.published_version = x.current;
    x.published_document_id = docId;
    x.updated_at = now();
    return x;
  });
  if (!published) return null;
  // il testo estratto lo scrive il ruolo di servizio, come per i documenti caricati
  const pages = [{ page: 1, text }];
  const chunks = chunkPages(pages).map((c) => ({ ordinal: c.ordinal, page: c.page, char_start: c.start, char_end: c.end, text: c.text }));
  const svc = await serviceRepo();
  await svc.saveExtraction(docId, pages, chunks);
  await svc.setDocumentStatus(docId, "ready", { page_count: 1, error: null });
  return published;
}

export async function renameDraft(id: string, name: string): Promise<void> {
  await (await repo()).withDraft(id, (d) => {
    if (d) { d.name = name.slice(0, 200); d.updated_at = now(); }
  });
}
