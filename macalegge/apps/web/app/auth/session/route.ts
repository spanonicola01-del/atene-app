// Riceve i dati di accesso letti dal browser dopo "#" (link d'invito standard di Supabase) e apre la sessione.
// Supabase verifica i dati prima di accettarli; si accettano solo richieste partite da Macalegge stesso,
// così un altro sito non può far entrare qualcuno con l'account di un altro.
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { authEnabled, siteUrl } from "@/lib/auth/config";
import { supabaseServer } from "@/lib/auth/server";

const Body = z.object({ access_token: z.string().min(20).max(4096), refresh_token: z.string().min(1).max(512) });

export async function POST(request: NextRequest) {
  if (!authEnabled()) return NextResponse.json({ error: "Accesso non configurato" }, { status: 404 });
  const origin = request.headers.get("origin");
  const allowed = new Set([request.nextUrl.origin, siteUrl(request.nextUrl.origin)]);
  if (!origin || !allowed.has(origin)) return NextResponse.json({ error: "Richiesta non valida" }, { status: 403 });
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Richiesta non valida" }, { status: 400 });
  const { error } = await (await supabaseServer()).auth.setSession(body.data);
  if (error) {
    console.error("apertura della sessione dal link non riuscita:", error.code ?? error.message);
    return NextResponse.json({ error: "Link non valido o scaduto" }, { status: 401 });
  }
  return NextResponse.json({ ok: true });
}
