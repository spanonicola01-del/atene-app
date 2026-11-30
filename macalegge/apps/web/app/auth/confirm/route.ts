// Link dell'email (accesso o invito): verifica il codice e apre la sessione.
// Funziona anche se il link si apre su un altro dispositivo (per esempio l'email letta sul telefono).
import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { authEnabled, safeNext } from "@/lib/auth/config";
import { supabaseServer } from "@/lib/auth/server";

const TYPES: EmailOtpType[] = ["email", "magiclink", "invite"];

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const next = safeNext(url.searchParams.get("next"));
  const fail = new URL("/login?errore=link", url.origin);
  if (!authEnabled() || !tokenHash || !type || !TYPES.includes(type)) return NextResponse.redirect(fail);

  const { error } = await (await supabaseServer()).auth.verifyOtp({ token_hash: tokenHash, type });
  if (error) {
    console.error("verifica del link non riuscita:", error.code ?? error.message);
    return NextResponse.redirect(fail);
  }
  return NextResponse.redirect(new URL(next, url.origin));
}
