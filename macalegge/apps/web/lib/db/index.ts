// Quale livello dati usare.
// - Senza DATABASE_URL: file JSON di prova (nessun utente, nessuna regola).
// - Con DATABASE_URL: Postgres con le regole di accesso, come la persona collegata con Supabase.
//   Solo se il database è su questo computer e Supabase Auth non è configurato, si può usare un utente di prova
//   fisso (MACALEGGE_LOCAL_USER): serve per le prove automatiche e non può mai valere per un database online.
import { authEnabled } from "../auth/config";
import { jsonRepo } from "./json";
import { NotSignedIn, type Repo } from "./types";

export * from "./types";

const databaseUrl = () => process.env.DATABASE_URL ?? "";

export async function currentUserId(): Promise<string | null> {
  const url = databaseUrl();
  if (authEnabled()) {
    const { currentUser } = await import("../auth/server");
    return (await currentUser())?.id ?? null;
  }
  const { isLocalDatabase } = await import("./pg");
  const local = process.env.MACALEGGE_LOCAL_USER;
  return local && url && isLocalDatabase(url) ? local : null;
}

/** Il livello dati per chi fa la richiesta. Con il database, senza un utente collegato lancia NotSignedIn. */
export async function repo(): Promise<Repo> {
  const url = databaseUrl();
  if (!url) return jsonRepo;
  const uid = await currentUserId();
  if (!uid) throw new NotSignedIn();
  const { pgRepo } = await import("./pg");
  return pgRepo(url, { uid });
}

/** Per i lavori in background (elaborazione dei documenti, Review): ruolo di servizio, senza regole per utente.
 *  Chi lo usa deve aver già verificato, con repo(), che la persona può agire su quel dato. */
export async function serviceRepo(): Promise<Repo> {
  const url = databaseUrl();
  if (!url) return jsonRepo;
  const { pgRepo } = await import("./pg");
  return pgRepo(url, "service");
}

export const usesDatabase = () => !!databaseUrl();
