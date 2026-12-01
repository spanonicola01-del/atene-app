"use server";
// Aggiornamento dell'archivio della giurisprudenza: lo avvia solo un amministratore dello studio.
// Gira in background sul server (alcuni minuti); la pagina ne mostra l'avanzamento.
import { revalidatePath } from "next/cache";
import { currentUser, supabaseServer } from "@/lib/auth/server";
import { runSync, syncState, type SyncState } from "@/lib/caselaw/sync";

async function isAdmin(): Promise<boolean> {
  const me = await currentUser();
  if (!me) return false;
  const { data } = await (await supabaseServer()).rpc("team_directory");
  return ((data ?? []) as { user_id: string; role: string }[]).some((p) => p.user_id === me.id && p.role !== "member");
}

export async function startCaseLawSync(): Promise<{ error: string | null }> {
  if (!(await isAdmin())) return { error: "Solo gli amministratori dello studio possono aggiornare l'archivio." };
  if (syncState().running) return { error: null };
  void runSync([...["corte", "openga", "coni"] as const], undefined, (m) => console.log("archivio giurisprudenza:", m))
    .catch((e) => console.error("archivio giurisprudenza: aggiornamento non riuscito:", e));
  revalidatePath("/settings");
  return { error: null };
}

export async function caseLawSyncState(): Promise<SyncState | null> {
  return (await isAdmin()) ? syncState() : null;
}
