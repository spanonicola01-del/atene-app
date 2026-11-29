import { NextResponse } from "next/server";
import { z } from "zod";
import { answerFromDocuments } from "@/lib/answer";
import { addMessage, findByIdempotency, getChat, getProjectChunks, listMessages } from "@/lib/store";

const Body = z.object({
  content: z.string().trim().min(1).max(8000),
  idempotencyKey: z.string().uuid(),
  documentIds: z.array(z.string().uuid()).max(50).optional(),
});

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!getChat(id)) return NextResponse.json({ error: "Chat non trovata" }, { status: 404 });
  return NextResponse.json(listMessages(id));
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const chat = getChat(id);
  if (!chat) return NextResponse.json({ error: "Chat non trovata" }, { status: 404 });
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Richiesta non valida" }, { status: 400 });

  // doppio clic su "invia": stessa chiave => stessa coppia domanda/risposta
  const existing = findByIdempotency(id, body.data.idempotencyKey);
  if (existing) {
    const all = listMessages(id);
    const i = all.findIndex((m) => m.id === existing.id);
    return NextResponse.json({ user: existing, assistant: all[i + 1] ?? null });
  }

  const user = addMessage({ chat_id: id, role: "user", content: body.data.content, status: "done", grounded: true,
    steps: [], citations: [], idempotency_key: body.data.idempotencyKey });
  const a = answerFromDocuments(body.data.content, getProjectChunks(chat.project_id, body.data.documentIds));
  const assistant = addMessage({ chat_id: id, role: "assistant", content: a.content, status: "done", grounded: a.grounded,
    steps: a.steps, citations: a.citations, idempotency_key: null });
  return NextResponse.json({ user, assistant }, { status: 201 });
}
