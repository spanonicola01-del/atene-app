// Accesso con Supabase. Senza le variabili l'app resta in modalità di prova, senza login (come prima).
// Pure, senza dipendenze da Next: usate anche dal proxy e dai test.
// Tutto l'accesso passa dal server: le variabili NON hanno il prefisso NEXT_PUBLIC_, che Next "congela" al momento
// della build. Così si leggono all'avvio dell'app e non finiscono nel codice mandato al browser.

const env = () => process.env;
export const supabaseUrl = () => env().SUPABASE_URL ?? "";
export const supabasePublishableKey = () => env().SUPABASE_PUBLISHABLE_KEY ?? "";

export function authEnabled(e: Record<string, string | undefined> = env()): boolean {
  return !!(e.SUPABASE_URL && e.SUPABASE_PUBLISHABLE_KEY);
}

/** Pagine raggiungibili senza essere collegati. */
export function isPublicPath(path: string): boolean {
  return path === "/login" || path.startsWith("/auth/");
}

/** Dove tornare dopo il link: solo percorsi interni, mai un altro sito ("//sito", "https://…", "/\\sito"). */
export function safeNext(next: string | null | undefined, fallback = "/"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\") || /[\r\n]/.test(next)) return fallback;
  if (isPublicPath(next.split("?")[0])) return fallback;
  return next;
}

/** Email come la confronta il database (minuscole, senza spazi); null se non è un indirizzo plausibile. */
export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const e = raw.trim().toLowerCase();
  return e.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) ? e : null;
}

/** Indirizzo pubblico dell'app, per i link nelle email (impostato in produzione, altrimenti quello della richiesta). */
export function siteUrl(requestOrigin: string): string {
  return (env().SITE_URL || requestOrigin).replace(/\/+$/, "");
}
