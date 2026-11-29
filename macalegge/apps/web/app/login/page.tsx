import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";

export const metadata = { title: "Accedi" };

export default function Login() {
  return (
    <main className="grid min-h-dvh place-items-center bg-surface px-4">
      <form className="grid w-full max-w-sm gap-4 rounded-lg border border-border bg-bg p-6 shadow-card" aria-describedby="login-note">
        <h1 className="text-xl">Accedi</h1>
        <Field label="Email di lavoro" type="email" name="email" autoComplete="email" required disabled />
        <Button type="submit" disabled>Ricevi il link di accesso</Button>
        <p id="login-note" className="text-sm text-text-muted">L'accesso arriva con Supabase nella fase Backend. Per ora l'app si apre senza login.</p>
      </form>
    </main>
  );
}
