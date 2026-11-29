import { Search } from "lucide-react";
import { ComingSoon } from "@/components/coming-soon";

export const metadata = { title: "Cerca" };
export default function Page() {
  return <ComingSoon icon={<Search />} title="Cerca" what="Una ricerca su chat, documenti, review e modelli di tutte le pratiche (Cmd+K)." milestone="tappa 3 dell'ordine di costruzione" />;
}
