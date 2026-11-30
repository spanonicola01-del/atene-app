import { NextResponse } from "next/server";
import { z } from "zod";
import { ACCEPTED, MAX_BYTES, processDocument } from "@/lib/process";
import { createDocument, getProject, listDocuments } from "@/lib/store";

export const runtime = "nodejs";

export async function GET(req: Request) {
  const projectId = new URL(req.url).searchParams.get("projectId") ?? "";
  if (!await getProject(projectId)) return NextResponse.json({ error: "Progetto non trovato" }, { status: 404 });
  return NextResponse.json(await listDocuments(projectId));
}

const Meta = z.object({ projectId: z.string().min(1).max(64) });

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "Richiesta non valida" }, { status: 400 });
  const meta = Meta.safeParse({ projectId: form.get("projectId") });
  const file = form.get("file");
  if (!meta.success || !(file instanceof File)) return NextResponse.json({ error: "Manca il file o il progetto" }, { status: 400 });
  if (!await getProject(meta.data.projectId)) return NextResponse.json({ error: "Progetto non trovato" }, { status: 404 });
  if (!(file.type in ACCEPTED)) return NextResponse.json({ error: "Formato non supportato: carica un PDF o un file di testo." }, { status: 415 });
  if (file.size === 0) return NextResponse.json({ error: "Il file è vuoto." }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "Il file supera i 50 MB." }, { status: 413 });

  const name = file.name.replace(/[\u0000-\u001f]/g, "").slice(0, 255) || "documento";
  const doc = await createDocument({ project_id: meta.data.projectId, name, mime_type: file.type, size_bytes: file.size }, Buffer.from(await file.arrayBuffer()));
  // In produzione: evento Inngest `document.process`. Qui si elabora in coda, dopo la risposta.
  void processDocument(doc.id);
  return NextResponse.json(doc, { status: 201 });
}
