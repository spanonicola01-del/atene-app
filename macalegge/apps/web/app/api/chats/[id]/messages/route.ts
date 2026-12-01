import { NextResponse } from "next/server";
import { z } from "zod";
import { answerWithSources, type Answer } from "@/lib/answer";
import { aiEnabled, aiErrorMessage, answer, providerLabel } from "@/lib/ai";
import { assembleAnswer, buildSources } from "@/lib/ai/answer-ai";
import { SOURCE_GROUPS, getHeadnotes, searchDecisions, type Court, type SourceGroup } from "@/lib/caselaw/store";
import { findNorms, type NormHit } from "@/lib/norms/fetch";
import { parseReferences } from "@/lib/norms/refs";
import { addMessage, findByIdempotency, getChat, getProjectChunks, listMessages } from "@/lib/store";

const Body = z.object({
  content: z.string().trim().min(1).max(8000),
  idempotencyKey: z.string().uuid(),
  documentIds: z.array(z.string().uuid()).max(50).optional(),
  // "docs" = documenti della pratica; gli altri sono gruppi di giurisprudenza pubblica
  sources: z.array(z.enum(["docs", "normativa", "corte_costituzionale", "giustizia_amministrativa", "giustizia_sportiva"])).max(5).default(["docs"]),
});

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!await getChat(id)) return NextResponse.json({ error: "Chat non trovata" }, { status: 404 });
  return NextResponse.json(await listMessages(id));
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const chat = await getChat(id);
  if (!chat) return NextResponse.json({ error: "Chat non trovata" }, { status: 404 });
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Richiesta non valida" }, { status: 400 });

  // doppio clic su "invia": stessa chiave => stessa coppia domanda/risposta
  const existing = await findByIdempotency(id, body.data.idempotencyKey);
  if (existing) {
    const all = await listMessages(id);
    const i = all.findIndex((m) => m.id === existing.id);
    return NextResponse.json({ user: existing, assistant: all[i + 1] ?? null });
  }

  const user = await addMessage({ chat_id: id, role: "user", content: body.data.content, status: "done", grounded: true,
    steps: [], citations: [], idempotency_key: body.data.idempotencyKey });
  const { sources, content, documentIds } = body.data;
  const groups = sources.filter((x): x is SourceGroup => x !== "docs" && x !== "normativa");
  const courts = groups.flatMap((g) => SOURCE_GROUPS[g].courts as Court[]);
  const searched = [...(sources.includes("docs") ? ["Documenti della pratica"] : []), ...(sources.includes("normativa") ? ["Leggi e regolamenti"] : []),
    ...groups.map((g) => SOURCE_GROUPS[g].label)];
  let decisions: Awaited<ReturnType<typeof searchDecisions>> = [];
  try {
    decisions = await Promise.all((await searchDecisions(content, courts, 4)).map(async (d) => ({ ...d, headnotes: await getHeadnotes(d.id) })));
  } catch (e) { console.error("ricerca giurisprudenza non riuscita:", e); /* si risponde con le altre fonti */ }
  let norms: NormHit[] = [];
  const normErrors: string[] = [];
  if (sources.includes("normativa")) {
    try {
      const r = await findNorms(content, parseReferences(content));
      norms = r.hits;
      normErrors.push(...r.errors);
    } catch (e) { console.error("ricerca normativa non riuscita:", e); normErrors.push("fonti normative non raggiungibili"); }
  }
  const passages = sources.includes("docs") ? await getProjectChunks(chat.project_id, documentIds) : [];
  let a: Answer = answerWithSources(content, passages, decisions, searched, norms);
  if (aiEnabled() && searched.length) {
    const entries = buildSources(content, passages, norms, decisions);
    if (entries.length) {
      try {
        const out = await answer(content, entries.map((e) => e.source));
        a = assembleAnswer(out.parts, entries, [`Cercato in: ${searched.join(", ")}`], providerLabel());
        if (out.note) a.steps.push(out.note);
      } catch (e) {
        console.error("risposta con l'AI non riuscita:", e);
        a.steps.push(`${aiErrorMessage(e)}: risposta in modalità di prova.`);
      }
    }
  }
  if (normErrors.length) a.steps.push(`Normativa, non trovato: ${normErrors.join("; ")}`);
  if (sources.includes("normativa") && !parseReferences(content).length)
    a.steps.push("Per le leggi italiane scrivi il riferimento (es. art. 1571 c.c., art. 27 l. 392/1978): la ricerca per parole di Normattiva non ordina per pertinenza.");
  const assistant = await addMessage({ chat_id: id, role: "assistant", content: a.content, status: "done", grounded: a.grounded,
    steps: a.steps, citations: a.citations, idempotency_key: null });
  return NextResponse.json({ user, assistant }, { status: 201 });
}
