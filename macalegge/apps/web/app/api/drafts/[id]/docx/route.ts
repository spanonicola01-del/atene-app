import { exportDocx } from "@/lib/docx";
import { currentHtml, getDraft } from "@/lib/draft-store";

export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const d = await getDraft((await params).id);
  if (!d) return new Response("Bozza non trovata", { status: 404 });
  const v = Number(new URL(req.url).searchParams.get("version"));
  const html = Number.isInteger(v) && v > 0 ? d.versions.find((x) => x.number === v)?.html : currentHtml(d);
  if (!html) return new Response("Versione non trovata", { status: 404 });
  const bytes = await exportDocx(html, d.name);
  const file = (d.name.replace(/[^\p{L}\p{N} ._-]/gu, "").trim() || "bozza") + ".docx";
  return new Response(new Uint8Array(bytes), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "content-disposition": `attachment; filename="bozza.docx"; filename*=UTF-8''${encodeURIComponent(file)}`,
    },
  });
}
