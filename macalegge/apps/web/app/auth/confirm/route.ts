// Ritorno dal link dell'email (accesso o invito). Tre forme, a seconda dei modelli email di Supabase:
// 1. ?token_hash=…&type=…  modelli personalizzati (servono un SMTP proprio): funziona su qualsiasi dispositivo;
// 2. ?code=…               link di accesso standard (flusso PKCE): va aperto nello stesso browser della richiesta;
// 3. #access_token=…       invito standard: i dati sono dopo "#", li legge solo il browser e li passa a /auth/session.
import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { authEnabled, publicOrigin, safeNext } from "@/lib/auth/config";
import { supabaseServer } from "@/lib/auth/server";

const TYPES: EmailOtpType[] = ["email", "magiclink", "invite"];

/** Pagina minima che legge i dati dopo "#" e li manda al server; nessun dato resta nell'indirizzo. */
function fragmentPage(next: string) {
  const html = `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Accesso a Macalegge</title><meta name="referrer" content="no-referrer"></head>
<body style="font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0">
<p id="m">Accesso in corso…</p>
<script>
(function () {
  var h = new URLSearchParams(location.hash.slice(1));
  history.replaceState(null, "", location.pathname);
  var fail = function () { location.replace("/login?errore=link"); };
  if (h.get("error") || !h.get("access_token") || !h.get("refresh_token")) return fail();
  fetch("/auth/session", { method: "POST", headers: { "content-type": "application/json" }, credentials: "same-origin",
    body: JSON.stringify({ access_token: h.get("access_token"), refresh_token: h.get("refresh_token") }) })
    .then(function (r) { r.ok ? location.replace(${JSON.stringify(next)}) : fail(); }, fail);
})();
</script></body></html>`;
  return new NextResponse(html, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "referrer-policy": "no-referrer" },
  });
}

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const base = publicOrigin(request.headers);
  const next = safeNext(url.searchParams.get("next"));
  const fail = (why: string) => {
    console.error("verifica del link non riuscita:", why);
    return NextResponse.redirect(new URL("/login?errore=link", base));
  };
  if (!authEnabled()) return NextResponse.redirect(new URL("/login", base));
  if (url.searchParams.get("error")) return fail(url.searchParams.get("error_code") ?? "errore dal link");

  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const code = url.searchParams.get("code");

  if (tokenHash && type && TYPES.includes(type)) {
    const { error } = await (await supabaseServer()).auth.verifyOtp({ token_hash: tokenHash, type });
    return error ? fail(error.code ?? error.message) : NextResponse.redirect(new URL(next, base));
  }
  if (code) {
    const { error } = await (await supabaseServer()).auth.exchangeCodeForSession(code);
    return error ? fail(error.code ?? error.message) : NextResponse.redirect(new URL(next, base));
  }
  // nessun dato nella parte che il server vede: forse è dopo "#" (invito standard)
  return fragmentPage(next);
}
