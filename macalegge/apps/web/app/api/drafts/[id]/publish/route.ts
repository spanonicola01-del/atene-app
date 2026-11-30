import { NextResponse } from "next/server";
import { publishDraft } from "@/lib/draft-store";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const d = await publishDraft((await params).id);
  return d ? NextResponse.json({ published_version: d.published_version }) : NextResponse.json({ error: "Bozza non trovata" }, { status: 404 });
}
