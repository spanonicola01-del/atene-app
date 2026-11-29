import { Scale } from "lucide-react";
import { ComingSoon } from "@/components/coming-soon";

export const metadata = { title: "Review" };
export default function Page() {
  return <ComingSoon icon={<Scale />} title="Review dei contratti"
    what="Qui sceglierai un playbook e un contratto: l'esito arriva Topic per Topic, con badge di rischio e citazioni."
    milestone="tappa 2b dell'ordine di costruzione" />;
}
