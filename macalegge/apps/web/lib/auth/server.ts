// Client Supabase lato server, con la sessione nei cookie http-only. Le query passano dalle regole di accesso (RLS).
import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient as createPlainClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { authEnabled, supabasePublishableKey, supabaseUrl } from "./config";

export async function supabaseServer() {
  const store = await cookies();
  return createServerClient(supabaseUrl(), supabasePublishableKey(), {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        // nei Server Component i cookie non si scrivono: il proxy rinnova comunque la sessione
        try { for (const { name, value, options } of list) store.set(name, value, options); } catch { /* sola lettura */ }
      },
    },
  });
}

/** Utente collegato, verificato con Supabase (non solo letto dal cookie). null se nessuno o login disattivato. */
export async function currentUser() {
  if (!authEnabled()) return null;
  const { data, error } = await (await supabaseServer()).auth.getUser();
  return error ? null : data.user;
}

/**
 * Client con la chiave segreta: salta le regole di accesso. Solo per inviare gli inviti e
 * far rientrare chi ha già un account, sempre dopo aver verificato che chi chiede è amministratore.
 */
export function supabaseService() {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("SUPABASE_SECRET_KEY mancante: serve per inviare gli inviti");
  return createPlainClient(supabaseUrl(), secret, { auth: { persistSession: false, autoRefreshToken: false } });
}
