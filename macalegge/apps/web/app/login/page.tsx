import { redirect } from "next/navigation";
import { authEnabled, safeNext } from "@/lib/auth/config";
import { currentUser } from "@/lib/auth/server";
import { LoginForm } from "./login-form";

export const metadata = { title: "Accedi" };
export const dynamic = "force-dynamic";

const MESSAGES: Record<string, string> = {
  link: "Il link non è valido o è scaduto. Chiedine uno nuovo e aprilo nello stesso browser in cui l'hai chiesto.",
};

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const q = await searchParams;
  const next = safeNext(q.next);
  if (await currentUser()) redirect(next);
  const problem = q.errore ? MESSAGES[q.errore] ?? MESSAGES.link : null;
  return (
    <main className="grid min-h-dvh place-items-center bg-surface px-4">
      <div className="grid w-full max-w-sm gap-4 rounded-lg border border-border bg-bg p-6 shadow-card">
        <h1 className="text-xl">Accedi a Macalegge</h1>
        {problem && <p role="alert" className="rounded-md bg-danger-soft p-3 text-sm text-danger">{problem}</p>}
        {q.uscito && <p role="status" className="text-sm text-text-muted">Sei uscito.</p>}
        {authEnabled()
          ? <LoginForm next={next} />
          : <p className="text-sm text-text-muted">L'accesso non è ancora configurato: per ora l'app si apre senza login, in modalità di prova.</p>}
        <p className="text-xs text-text-muted">Si entra solo su invito dello studio.</p>
      </div>
    </main>
  );
}
