"use client";
import { useActionState } from "react";
import { MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { sendMagicLink, type LoginState } from "./actions";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(sendMagicLink, { sent: false, error: null });
  if (state.sent) {
    return (
      <div role="status" className="grid gap-2 text-sm">
        <p className="flex items-center gap-2 font-medium"><MailCheck className="h-4 w-4 text-success" aria-hidden /> Controlla la posta</p>
        <p className="text-text-muted">Se l'indirizzo è abilitato, ti abbiamo mandato un link per entrare. Vale per poco tempo e una sola volta.
          Se non arriva, guarda nella posta indesiderata o chiedi a chi gestisce lo studio di invitarti.</p>
      </div>
    );
  }
  return (
    <form action={action} className="grid gap-4" noValidate>
      <input type="hidden" name="next" value={next} />
      {/* dopo un errore il modulo si azzera: si rimette l'indirizzo scritto, così non va ribattuto */}
      <Field label="Email di lavoro" type="email" name="email" autoComplete="email" required error={state.error ?? undefined}
        defaultValue={state.email} key={state.email ?? ""} />
      <Button type="submit" loading={pending}>Ricevi il link di accesso</Button>
    </form>
  );
}
