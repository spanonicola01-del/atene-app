import { NextResponse } from "next/server";
import { z } from "zod";
import { PlaybookInput } from "@/lib/review-types";
import { getPlaybook, savePlaybook } from "@/lib/review-store";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  const pb = await getPlaybook((await params).id);
  return pb ? NextResponse.json(pb) : NextResponse.json({ error: "Playbook non trovato" }, { status: 404 });
}

const Body = z.object({ playbook: PlaybookInput, updated_at: z.string().min(1) });

export async function PUT(req: Request, { params }: Ctx) {
  const { id } = await params;
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Playbook non valido", issues: body.error.issues }, { status: 400 });
  const r = await savePlaybook(id, body.data.playbook, body.data.updated_at);
  if (r.ok) return NextResponse.json(r.playbook);
  if (r.reason === "not_found") return NextResponse.json({ error: "Playbook non trovato" }, { status: 404 });
  return NextResponse.json({ error: "Il playbook è stato modificato altrove nel frattempo.", current: r.current }, { status: 409 });
}
