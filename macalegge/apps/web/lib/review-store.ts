// Playbook ed esecuzioni di Review, sul livello dati di chi fa la richiesta.
import { repo, serviceRepo, type PlaybookSave, type Repo } from "./db";
import { extractiveJudge, runReview, type Judge } from "./review";
import type { Playbook, PlaybookInputT, ReviewRun } from "./review-types";

const now = () => new Date().toISOString();

export const listPlaybooks = async () => (await repo()).listPlaybooks();
export const getPlaybook = async (id: string) => (await repo()).getPlaybook(id);
export const createPlaybook = async (input: PlaybookInputT) => (await repo()).createPlaybook(input);
export type SaveResult = PlaybookSave;
/** Salva l'intero albero. `expectedUpdatedAt` evita di sovrascrivere modifiche fatte altrove nel frattempo. */
export const savePlaybook = async (id: string, input: PlaybookInputT, expectedUpdatedAt: string): Promise<SaveResult> =>
  (await repo()).updatePlaybookIf(id, input, expectedUpdatedAt);

export const listRuns = async (projectId: string) => (await repo()).listRuns(projectId);
export const getRun = async (id: string) => (await repo()).getRun(id);

export async function createRun(projectId: string, playbook: Playbook, documentIds: string[], judge: Judge = extractiveJudge): Promise<ReviewRun> {
  return (await repo()).createRun({
    project_id: projectId, playbook_id: playbook.id, playbook_snapshot: structuredClone(playbook),
    document_ids: documentIds, status: "pending", judge: judge.name, error: null, results: [], finished_at: null,
  });
}

/** Lavoro in background (in produzione il job `review.run`), con il ruolo di servizio:
 *  l'esecuzione è stata creata da chi poteva vedere la pratica, e legge solo i documenti scelti allora. */
export async function executeRun(id: string, judge: Judge = extractiveJudge, db?: Repo): Promise<void> {
  const r = db ?? (await serviceRepo());
  const run = await r.getRun(id);
  if (!run) return;
  await r.updateRun(id, { status: "running" });
  try {
    const passages = await r.getProjectChunks(run.project_id, run.document_ids);
    const results = await runReview(run.playbook_snapshot, passages, judge);
    await r.updateRun(id, { status: "done", results, finished_at: now() });
  } catch (e) {
    console.error("Review non riuscita:", e);
    await r.updateRun(id, { status: "failed", error: e instanceof Error ? e.message : "Review non riuscita", finished_at: now() });
  }
}
