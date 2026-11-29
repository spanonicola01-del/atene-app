import { PenLine } from "lucide-react";
import { ComingSoon } from "@/components/coming-soon";

export const metadata = { title: "Stesura" };
export default function Page() {
  return <ComingSoon icon={<PenLine />} title="Stesura"
    what="Qui troverai bozze e modelli: l'editor con l'AI a fianco, le modifiche mirate e la cronologia delle versioni."
    milestone="tappa 2c dell'ordine di costruzione" />;
}
