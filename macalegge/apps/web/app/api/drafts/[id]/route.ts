import { NextResponse } from "next/server";
import { z } from "zod";
import { MAX_HTML } from "@/lib/docx";
import { getDraft, renameDraft, saveDraft } from "@/lib/draft-store";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const d = await getDraft((await params).id);
  return d ? NextResponse.json(d) : NextResponse.json({ error: "Bozza non trovata" }, { status: 404 });
}

const Save = z.object({
  session: z.string().uuid(),
  html: z.string().max(MAX_HTML, "La bozza supera la dimensione massima."),
  baseVersion: z.number().int().positive(),
  label: z.enum(["manual", "autosave"]),
});

export async function PUT(req: Request, { params }: Ctx) {
  const body = Save.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: body.error.issues[0]?.message ?? "Richiesta non valida" }, { status: 400 });
  const r = await saveDraft((await params).id, body.data.session, body.data.html, body.data.baseVersion, body.data.label);
  if (r.ok) return NextResponse.json({ current: r.draft.current, published_version: r.draft.published_version, updated_at: r.draft.updated_at, name: r.draft.name });
  const status = { not_found: 404, locked: 423, conflict: 409 }[r.reason];
  const error = { not_found: "Bozza non trovata", locked: "Un collega sta modificando questa bozza.", conflict: "La bozza è cambiata dopo che l'hai aperta." }[r.reason];
  return NextResponse.json({ error, reason: r.reason }, { status });
}

const Rename = z.object({ name: z.string().trim().min(1).max(200) });

export async function PATCH(req: Request, { params }: Ctx) {
  const body = Rename.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Nome non valido" }, { status: 400 });
  const id = (await params).id;
  if (!await getDraft(id)) return NextResponse.json({ error: "Bozza non trovata" }, { status: 404 });
  await renameDraft(id, body.data.name);
  return NextResponse.json({ ok: true });
}
