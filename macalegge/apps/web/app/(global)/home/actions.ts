"use server";
// Nuova pratica. Con il database la crea la persona collegata, nel suo studio (lo verificano le regole di accesso).
import { redirect } from "next/navigation";
import { z } from "zod";
import { NoFirm } from "@/lib/db";
import { createProject } from "@/lib/store";

export interface NewProjectState { error: string | null }
const Input = z.object({
  name: z.string().trim().min(1, "Scrivi il nome della pratica.").max(200, "Il nome è troppo lungo (massimo 200 caratteri)."),
  practice_area: z.string().trim().max(120).transform((s) => s || null),
  shared: z.boolean(),
});

export async function newProject(_prev: NewProjectState, form: FormData): Promise<NewProjectState> {
  const parsed = Input.safeParse({ name: form.get("name") ?? "", practice_area: form.get("practice_area") ?? "", shared: form.get("shared") === "on" });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Dati non validi." };
  let id: string;
  try {
    id = (await createProject(parsed.data)).id;
  } catch (e) {
    if (e instanceof NoFirm) return { error: "Il tuo account non fa ancora parte dello studio: chiedi a chi lo gestisce di invitarti." };
    console.error("creazione della pratica non riuscita:", e instanceof Error ? e.message : e);
    return { error: "Pratica non creata. Riprova." };
  }
  redirect(`/p/${id}/chat`);
}
