"use client";
import { useActionState } from "react";
import { UserMinus, UserPlus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { inviteMember, removeMember, type ActionState } from "./team-actions";

export interface Person { user_id: string; email: string; full_name: string | null; role: "owner" | "admin" | "member"; last_sign_in_at: string | null }
const ROLE = { owner: "Titolare", admin: "Amministratore", member: "Membro" } as const;

export function TeamPanel({ people, meId, isAdmin }: { people: Person[]; meId: string; isAdmin: boolean }) {
  const [state, invite, pending] = useActionState<ActionState, FormData>(inviteMember, { ok: null, error: null });
  return (
    <div className="grid gap-4">
      <ul className="grid gap-2" aria-label="Persone dello studio">
        {people.map((p) => (
          <li key={p.user_id} className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-bg p-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{p.full_name || p.email}{p.user_id === meId && " (tu)"}</p>
              {p.full_name && <p className="truncate text-xs text-text-muted">{p.email}</p>}
            </div>
            <Badge>{ROLE[p.role]}</Badge>
            {!p.last_sign_in_at && <Badge tone="warning">In attesa del primo accesso</Badge>}
            {isAdmin && p.user_id !== meId && p.role !== "owner" && (
              <form action={removeMember.bind(null, p.user_id)}>
                <Button type="submit" variant="ghost" size="sm" aria-label={`Togli ${p.email} dallo studio`}>
                  <UserMinus className="h-4 w-4" aria-hidden /> Togli
                </Button>
              </form>
            )}
          </li>
        ))}
      </ul>

      {isAdmin ? (
        <form action={invite} className="grid gap-3 rounded-md border border-border bg-surface p-4" aria-label="Invita una persona">
          <p className="flex items-center gap-2 text-sm font-medium"><UserPlus className="h-4 w-4" aria-hidden /> Invita una persona dello studio</p>
          <Field label="Email" type="email" name="email" autoComplete="off" required error={state.error ?? undefined} />
          <div className="grid gap-1">
            <label htmlFor="invite-role" className="text-sm font-medium">Ruolo</label>
            <select id="invite-role" name="role" defaultValue="member" className="h-10 rounded-md border border-border-input bg-bg px-3 text-base">
              <option value="member">Membro: lavora sulle pratiche</option>
              <option value="admin">Amministratore: può anche invitare e togliere persone</option>
            </select>
          </div>
          <Button type="submit" loading={pending} className="justify-self-start">Manda l'invito</Button>
          {state.ok && <p role="status" className="text-sm text-success">{state.ok}</p>}
        </form>
      ) : (
        <p className="text-sm text-text-muted">Per invitare qualcuno chiedi a un amministratore dello studio.</p>
      )}
    </div>
  );
}
