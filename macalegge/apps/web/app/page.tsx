import { redirect } from "next/navigation";
import { listProjects } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function Index() {
  // dopo l'accesso si atterra su una chat vuota nel progetto attivo; senza pratiche, sulla Home per crearne una
  const first = (await listProjects())[0];
  redirect(first ? `/p/${first.id}/chat` : "/home");
}
