import { NextResponse } from "next/server";
import { z } from "zod";
import { setPinned } from "@/lib/draft-store";

const Body = z.object({ number: z.number().int().positive(), pinned: z.boolean() });

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Richiesta non valida" }, { status: 400 });
  return await setPinned((await params).id, body.data.number, body.data.pinned)
    ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Versione non trovata" }, { status: 404 });
}
