import { redirect } from "next/navigation";
import { listProjects } from "@/lib/store";

export const dynamic = "force-dynamic";

export default function Index() {
  // dopo l'accesso si atterra su una chat vuota nel progetto attivo
  redirect(`/p/${listProjects()[0].id}/chat`);
}
