"use client";
import { useActionState } from "react";
import { FolderPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/input";
import { newProject, type NewProjectState } from "./actions";

export function NewProject({ open }: { open: boolean }) {
  const [state, action, pending] = useActionState<NewProjectState, FormData>(newProject, { error: null });
  return (
    <details open={open} className="rounded-lg border border-border bg-bg p-4">
      <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium">
        <FolderPlus className="h-4 w-4" aria-hidden /> Nuova pratica
      </summary>
      <form action={action} className="mt-4 grid gap-3">
        <Field label="Nome della pratica" name="name" required maxLength={200} placeholder="Es. Rossi c. Bianchi, locazione via Roma" error={state.error ?? undefined} />
        <Field label="Area (facoltativa)" name="practice_area" maxLength={120} placeholder="Es. Locazioni" />
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="shared" className="mt-1 h-4 w-4" />
          <span>Visibile a tutto lo studio <span className="text-text-muted">(altrimenti la vedono solo chi la crea e gli amministratori)</span></span>
        </label>
        <Button type="submit" loading={pending} className="justify-self-start">Crea la pratica</Button>
      </form>
    </details>
  );
}
