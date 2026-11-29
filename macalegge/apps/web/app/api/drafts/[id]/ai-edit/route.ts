import { NextResponse } from "next/server";
import { z } from "zod";
import { AiRefusal, aiEnabled, aiRewrite } from "@/lib/ai/claude";
import { MAX_HTML } from "@/lib/docx";
import { getDraft } from "@/lib/draft-store";

const Body = z.object({
  session: z.string().uuid(),
  selection: z.string().trim().min(1, "Seleziona prima il passaggio da modificare.").max(20_000),
  instruction: z.string().trim().min(3, "Scrivi cosa cambiare.").max(2000),
  documentText: z.string().max(MAX_HTML),
});

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!aiEnabled()) return NextResponse.json({ error: "L'AI non è configurata." }, { status: 503 });
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: body.error.issues[0]?.message ?? "Richiesta non valida" }, { status: 400 });
  const d = getDraft((await params).id);
  if (!d) return NextResponse.json({ error: "Bozza non trovata" }, { status: 404 });
  // solo chi sta modificando la bozza può chiedere una modifica
  if (d.lock_holder !== body.data.session || !d.lock_expires_at || d.lock_expires_at < new Date().toISOString())
    return NextResponse.json({ error: "Per usare l'AI devi avere la bozza aperta in modifica." }, { status: 423 });
  try {
    return NextResponse.json(await aiRewrite(body.data));
  } catch (e) {
    console.error("riscrittura con Claude non riuscita:", e);
    return NextResponse.json({ error: e instanceof AiRefusal ? "Claude ha rifiutato questa richiesta." : "Il servizio AI non ha risposto. Riprova." }, { status: 502 });
  }
}
