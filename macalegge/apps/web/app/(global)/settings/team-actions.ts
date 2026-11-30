"use server";
// Inviti e persone dello studio. Ogni azione passa dalle regole di accesso del database con la sessione
// di chi la chiede: se non è amministratore, il database rifiuta. La chiave segreta serve solo per l'email d'invito.
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { z } from "zod";
import { normalizeEmail, siteUrl } from "@/lib/auth/config";
import { currentUser, supabaseServer, supabaseService } from "@/lib/auth/server";

export interface ActionState { ok: string | null; error: string | null }
const Role = z.enum(["member", "admin"]);
const Id = z.string().uuid();

export async function inviteMember(_prev: ActionState, form: FormData): Promise<ActionState> {
  const me = await currentUser();
  if (!me) return { ok: null, error: "Devi essere collegato." };
  const email = normalizeEmail(form.get("email"));
  const role = Role.safeParse(form.get("role"));
  if (!email) return { ok: null, error: "Scrivi un indirizzo email valido." };
  if (!role.success) return { ok: null, error: "Scegli il ruolo." };

  const db = await supabaseServer();
  const { data: team } = await db.rpc("my_team");
  if (!team) return { ok: null, error: "Non fai parte di nessuno studio." };
  // l'inserimento riesce solo agli amministratori (regola inv_admin)
  const { data: inv, error } = await db.from("invitations")
    .insert({ team_id: team, email, role: role.data, invited_by: me.id }).select("id").single();
  if (error) {
    if (error.code === "23505") return { ok: null, error: "C'è già un invito aperto per questo indirizzo." };
    if (error.code === "42501") return { ok: null, error: "Solo gli amministratori dello studio possono invitare." };
    console.error("registrazione dell'invito non riuscita:", error.code);
    return { ok: null, error: "Invito non registrato. Riprova." };
  }

  const h = await headers();
  const origin = siteUrl(`${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`);
  const service = supabaseService();
  const sent = await service.auth.admin.inviteUserByEmail(email, { redirectTo: `${origin}/auth/confirm?next=%2F` });
  if (sent.error) {
    // ha già un account (per esempio era stato tolto): rientra subito con l'invito appena registrato
    if (sent.error.code === "email_exists" || sent.error.status === 422) {
      const { data: joined } = await service.rpc("accept_invitation_for_existing_user", { invitation_id: inv.id });
      if (joined) { revalidatePath("/settings"); return { ok: `${email} aveva già un account: ora è di nuovo nello studio.`, error: null }; }
    }
    console.error("invio dell'invito non riuscito:", sent.error.code ?? sent.error.status);
    await db.from("invitations").update({ revoked_at: new Date().toISOString() }).eq("id", inv.id);
    return { ok: null, error: "L'email d'invito non è partita. Riprova tra poco." };
  }
  revalidatePath("/settings");
  return { ok: `Invito mandato a ${email}. Compare tra le persone come «in attesa» finché non fa il primo accesso; se il link scade, può chiederne uno nuovo dalla pagina di accesso.`, error: null };
}

export async function removeMember(userId: string): Promise<void> {
  if (!Id.safeParse(userId).success || !(await currentUser())) return;
  // cancellazione ammessa solo agli amministratori, mai di se stessi né del titolare (regola team_members_admin_delete)
  await (await supabaseServer()).from("team_members").delete().eq("user_id", userId);
  revalidatePath("/settings");
}
