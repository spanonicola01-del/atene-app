import { NextResponse } from "next/server";
import { z } from "zod";
import { currentHtml, restoreVersion } from "@/lib/draft-store";

const Body = z.object({ session: z.string().uuid(), number: z.number().int().positive() });

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Richiesta non valida" }, { status: 400 });
  const r = await restoreVersion((await params).id, body.data.session, body.data.number);
  if (r.ok) return NextResponse.json({ current: r.draft.current, html: currentHtml(r.draft) });
  return NextResponse.json({ error: r.reason === "locked" ? "Un collega sta modificando questa bozza." : "Versione non trovata", reason: r.reason },
    { status: r.reason === "locked" ? 423 : 404 });
}
