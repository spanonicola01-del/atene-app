import { LayoutTemplate } from "lucide-react";
import { ComingSoon } from "@/components/coming-soon";

export const metadata = { title: "Modelli" };
export default function Page() {
  return <ComingSoon icon={<LayoutTemplate />} title="Modelli" what="Playbook, modelli di stesura e temi dello studio, riutilizzabili in ogni pratica." milestone="tappa 2b-2c dell'ordine di costruzione" />;
}
