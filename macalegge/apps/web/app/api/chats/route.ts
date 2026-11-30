import { NextResponse } from "next/server";
import { z } from "zod";
import { createChat, getProject } from "@/lib/store";

const Body = z.object({ projectId: z.string().min(1).max(64) });

export async function POST(req: Request) {
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Richiesta non valida" }, { status: 400 });
  if (!await getProject(body.data.projectId)) return NextResponse.json({ error: "Progetto non trovato" }, { status: 404 });
  return NextResponse.json(await createChat(body.data.projectId), { status: 201 });
}
