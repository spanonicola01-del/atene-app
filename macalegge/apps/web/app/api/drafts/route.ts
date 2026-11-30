import { NextResponse } from "next/server";
import { z } from "zod";
import { importDocx } from "@/lib/docx";
import { createDraft, UNTITLED } from "@/lib/draft-store";
import { DOCX, MAX_BYTES } from "@/lib/process";
import { getDocument, getProject, readDocumentBytes } from "@/lib/store";

export const runtime = "nodejs";

const Json = z.object({
  projectId: z.string().min(1).max(64),
  name: z.string().trim().max(200).optional(),
  source: z.enum(["empty", "document"]),
  documentId: z.string().uuid().optional(),
});
const stripExt = (n: string) => n.replace(/\.docx$/i, "");

export async function POST(req: Request) {
  // caricamento di un .docx dal computer
  if (req.headers.get("content-type")?.startsWith("multipart/form-data")) {
    const form = await req.formData().catch(() => null);
    const projectId = String(form?.get("projectId") ?? "");
    const file = form?.get("file");
    if (!await getProject(projectId)) return NextResponse.json({ error: "Progetto non trovato" }, { status: 404 });
    if (!(file instanceof File)) return NextResponse.json({ error: "Manca il file" }, { status: 400 });
    if (file.type !== DOCX && !/\.docx$/i.test(file.name)) return NextResponse.json({ error: "Si possono aprire solo file Word (.docx)." }, { status: 415 });
    if (file.size === 0 || file.size > MAX_BYTES) return NextResponse.json({ error: "Il file è vuoto o supera i 50 MB." }, { status: 413 });
    try {
      const html = await importDocx(Buffer.from(await file.arrayBuffer()));
      return NextResponse.json(await createDraft(projectId, stripExt(file.name), html), { status: 201 });
    } catch {
      return NextResponse.json({ error: "Il file Word non si apre: potrebbe essere danneggiato o protetto." }, { status: 422 });
    }
  }

  const body = Json.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Richiesta non valida" }, { status: 400 });
  const { projectId, name, source, documentId } = body.data;
  if (!await getProject(projectId)) return NextResponse.json({ error: "Progetto non trovato" }, { status: 404 });
  if (source === "empty") return NextResponse.json(await createDraft(projectId, name || UNTITLED, "<p></p>"), { status: 201 });

  const doc = documentId ? await getDocument(documentId) : null;
  if (!doc || doc.project_id !== projectId) return NextResponse.json({ error: "Documento non trovato in questa pratica" }, { status: 404 });
  if (doc.mime_type !== DOCX) return NextResponse.json({ error: "Nell'editor si aprono solo file Word (.docx)." }, { status: 415 });
  const html = await importDocx(await readDocumentBytes(doc)).catch(() => null);
  if (!html) return NextResponse.json({ error: "Il file Word non si apre." }, { status: 422 });
  return NextResponse.json(await createDraft(projectId, stripExt(doc.name), html), { status: 201 });
}
