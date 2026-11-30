import { NextResponse } from "next/server";
import { z } from "zod";
import { createRun, executeRun, getPlaybook } from "@/lib/review-store";
import { aiJudge, extractiveJudge } from "@/lib/review";
import { aiEnabled } from "@/lib/ai";
import { getDocument, getProject } from "@/lib/store";

const Body = z.object({
  projectId: z.string().min(1).max(64),
  playbookId: z.string().min(1).max(64),
  documentIds: z.array(z.string().uuid()).min(1, "Scegli almeno un documento").max(20),
});

export async function POST(req: Request) {
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: body.error.issues[0]?.message ?? "Richiesta non valida" }, { status: 400 });
  const { projectId, playbookId, documentIds } = body.data;
  if (!await getProject(projectId)) return NextResponse.json({ error: "Progetto non trovato" }, { status: 404 });
  const pb = await getPlaybook(playbookId);
  if (!pb) return NextResponse.json({ error: "Playbook non trovato" }, { status: 404 });
  if (pb.topics.length === 0) return NextResponse.json({ error: "Il playbook non ha ancora nessun tema." }, { status: 400 });
  for (const id of documentIds) {
    const d = await getDocument(id);
    if (!d || d.project_id !== projectId) return NextResponse.json({ error: "Documento non trovato in questa pratica" }, { status: 404 });
    if (d.status !== "ready") return NextResponse.json({ error: `«${d.name}» non è ancora pronto.` }, { status: 409 });
  }
  const judge = aiEnabled() ? aiJudge : extractiveJudge;
  const run = await createRun(projectId, pb, [...new Set(documentIds)], judge);
  void executeRun(run.id, judge); // in produzione: evento Inngest `review.run`
  return NextResponse.json(run, { status: 201 });
}
