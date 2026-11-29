// Playbook ed esecuzioni di Review sul livello dati di prova.
import { randomUUID } from "node:crypto";
import { getProjectChunks, mutate, read } from "./store";
import { extractiveJudge, runReview, type Judge } from "./review";
import type { Playbook, PlaybookInputT, ReviewRun } from "./review-types";

const now = () => new Date().toISOString();

export const listPlaybooks = () => [...(read().playbooks ?? [])].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
export const getPlaybook = (id: string) => (read().playbooks ?? []).find((p) => p.id === id) ?? null;

export function createPlaybook(input: PlaybookInputT): Playbook {
  const t = now();
  const pb: Playbook = { ...input, id: randomUUID(), created_at: t, updated_at: t };
  mutate((db) => { (db.playbooks ??= []).push(pb); });
  return pb;
}

export type SaveResult = { ok: true; playbook: Playbook } | { ok: false; reason: "not_found" | "conflict"; current?: Playbook };

/** Salva l'intero albero. `expectedUpdatedAt` evita di sovrascrivere modifiche fatte altrove nel frattempo. */
export function savePlaybook(id: string, input: PlaybookInputT, expectedUpdatedAt: string): SaveResult {
  return mutate((db) => {
    const pb = (db.playbooks ?? []).find((p) => p.id === id);
    if (!pb) return { ok: false, reason: "not_found" } as const;
    if (pb.updated_at !== expectedUpdatedAt) return { ok: false, reason: "conflict", current: pb } as const;
    Object.assign(pb, input, { updated_at: now() });
    return { ok: true, playbook: pb } as const;
  });
}

export const listRuns = (projectId: string) =>
  (read().reviewRuns ?? []).filter((r) => r.project_id === projectId).sort((a, b) => b.created_at.localeCompare(a.created_at));
export const getRun = (id: string) => (read().reviewRuns ?? []).find((r) => r.id === id) ?? null;

export function createRun(projectId: string, playbook: Playbook, documentIds: string[], judge: Judge = extractiveJudge): ReviewRun {
  const run: ReviewRun = {
    id: randomUUID(), project_id: projectId, playbook_id: playbook.id, playbook_snapshot: structuredClone(playbook),
    document_ids: documentIds, status: "pending", judge: judge.name, error: null, results: [], created_at: now(), finished_at: null,
  };
  mutate((db) => { (db.reviewRuns ??= []).push(run); });
  return run;
}

function updateRun(id: string, patch: Partial<ReviewRun>) {
  mutate((db) => {
    const r = (db.reviewRuns ?? []).find((x) => x.id === id);
    if (r) Object.assign(r, patch);
  });
}

/** In produzione è il job `review.run`; qui gira nel processo, dopo la risposta. */
export async function executeRun(id: string, judge: Judge = extractiveJudge): Promise<void> {
  const run = getRun(id);
  if (!run) return;
  updateRun(id, { status: "running" });
  try {
    const passages = getProjectChunks(run.project_id, run.document_ids);
    const results = await runReview(run.playbook_snapshot, passages, judge);
    updateRun(id, { status: "done", results, finished_at: now() });
  } catch (e) {
    updateRun(id, { status: "failed", error: e instanceof Error ? e.message : "Review non riuscita", finished_at: now() });
  }
}
