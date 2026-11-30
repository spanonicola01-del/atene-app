import { NextResponse } from "next/server";
import { z } from "zod";
import { acquireLock, releaseLock } from "@/lib/draft-store";

type Ctx = { params: Promise<{ id: string }> };
const Body = z.object({ session: z.string().uuid() });

export async function POST(req: Request, { params }: Ctx) {
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Richiesta non valida" }, { status: 400 });
  const r = await acquireLock((await params).id, body.data.session);
  if (r.ok) return NextResponse.json(r);
  return NextResponse.json({ error: r.reason === "locked" ? "Un collega sta modificando questa bozza." : "Bozza non trovata", reason: r.reason },
    { status: r.reason === "locked" ? 423 : 404 });
}

export async function DELETE(req: Request, { params }: Ctx) {
  const body = Body.safeParse(await req.json().catch(() => null));
  if (body.success) await releaseLock((await params).id, body.data.session);
  return NextResponse.json({ ok: true });
}
