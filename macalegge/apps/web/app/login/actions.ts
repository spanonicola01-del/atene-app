"use server";
// Invio del link di accesso. Solo per chi ha già un account (creato dall'invito): nessuna registrazione pubblica.
// Che l'indirizzo abbia un account o no, la risposta è la stessa: dal modulo non si scopre chi è dello studio.
import { headers } from "next/headers";
import { authEnabled, normalizeEmail, safeNext, siteUrl } from "@/lib/auth/config";
import { supabaseServer } from "@/lib/auth/server";

export interface LoginState { sent: boolean; error: string | null; email?: string }

export async function sendMagicLink(_prev: LoginState, form: FormData): Promise<LoginState> {
  if (!authEnabled()) return { sent: false, error: "L'accesso non è ancora configurato." };
  const typed = String(form.get("email") ?? "").slice(0, 254);
  const email = normalizeEmail(typed);
  if (!email) return { sent: false, error: "Scrivi un indirizzo email valido.", email: typed };
  const h = await headers();
  const origin = siteUrl(`${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`);
  const next = safeNext(String(form.get("next") ?? ""));
  const { error } = await (await supabaseServer()).auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: `${origin}/auth/confirm?next=${encodeURIComponent(next)}` },
  });
  // troppe richieste (Supabase limita gli invii di email)
  if (error?.status === 429) return { sent: false, error: "Troppe richieste. Riprova tra qualche minuto.", email };
  if (error) {
    console.error("invio del link di accesso non riuscito:", error.code ?? error.message);
    // servizio non raggiungibile o guasto: lo si dice, perché non riguarda la singola persona.
    // "indirizzo non abilitato" (4xx) resta invece nascosto dietro il messaggio generico.
    if (!error.status || error.status >= 500) return { sent: false, error: "Il servizio di accesso non risponde. Riprova tra poco.", email };
  }
  return { sent: true, error: null };
}
