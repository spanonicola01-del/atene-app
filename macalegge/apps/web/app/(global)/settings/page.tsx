import { Landmark, LogOut, Settings, Users } from "lucide-react";
import { ComingSoon } from "@/components/coming-soon";
import { Button } from "@/components/ui/button";
import { authEnabled } from "@/lib/auth/config";
import { currentUser, supabaseServer } from "@/lib/auth/server";
import { TeamPanel, type Person } from "./team-panel";
import { CaseLawPanel, type CaseLawInfo } from "./caselaw-panel";
import { countArticles, countByGroup, lastSyncs } from "@/lib/caselaw/store";
import { syncState } from "@/lib/caselaw/sync";

async function caseLawInfo(): Promise<CaseLawInfo> {
  try { return { counts: await countByGroup(), articles: await countArticles().catch(() => null), last: await lastSyncs(6) }; }
  catch (e) { console.error("archivio della giurisprudenza non disponibile:", e instanceof Error ? e.message : e); return { counts: null, articles: null, last: [] }; }
}

export const metadata = { title: "Impostazioni" };
export const dynamic = "force-dynamic";

export default async function Page() {
  if (!authEnabled()) {
    return <ComingSoon icon={<Settings />} title="Impostazioni" what="Account e persone dello studio arrivano con l'accesso (Supabase). Poi profilo, stile di scrittura, preferenze della chat e delle fonti." milestone="tappa 3 dell'ordine di costruzione" />;
  }
  const me = await currentUser();
  if (!me) return null; // il proxy ha già mandato al login
  const db = await supabaseServer();
  const { data } = await db.rpc("team_directory");
  const people = (data ?? []) as Person[];
  const isAdmin = people.some((p) => p.user_id === me.id && p.role !== "member");

  return (
    <div className="mx-auto grid max-w-chat gap-8 px-4 py-8">
      <h1 className="text-xl">Impostazioni</h1>

      <section className="grid gap-3" aria-labelledby="account">
        <h2 id="account" className="text-lg">Il tuo account</h2>
        <p className="text-sm">Sei collegato come <strong>{me.email}</strong>.</p>
        <div className="flex flex-wrap gap-2">
          <form action="/auth/signout" method="post">
            <Button type="submit" variant="secondary"><LogOut className="h-4 w-4" aria-hidden /> Esci</Button>
          </form>
          <form action="/auth/signout" method="post">
            <input type="hidden" name="scope" value="global" />
            <Button type="submit" variant="ghost">Esci da tutti i dispositivi</Button>
          </form>
        </div>
      </section>

      <section className="grid gap-3" aria-labelledby="team">
        <h2 id="team" className="flex items-center gap-2 text-lg"><Users className="h-5 w-5" aria-hidden /> Persone dello studio</h2>
        {people.length === 0
          ? <p className="text-sm text-text-muted">Il tuo account non fa ancora parte dello studio. Chiedi a chi lo gestisce di invitarti.</p>
          : <TeamPanel people={people} meId={me.id} isAdmin={isAdmin} />}
      </section>

      {isAdmin && (
        <section className="grid gap-3" aria-labelledby="caselaw">
          <h2 id="caselaw" className="flex items-center gap-2 text-lg"><Landmark className="h-5 w-5" aria-hidden /> Archivio della giurisprudenza</h2>
          <CaseLawPanel info={await caseLawInfo()} initial={syncState()} />
        </section>
      )}
    </div>
  );
}
