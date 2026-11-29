import { Settings } from "lucide-react";
import { ComingSoon } from "@/components/coming-soon";

export const metadata = { title: "Impostazioni" };
export default function Page() {
  return <ComingSoon icon={<Settings />} title="Impostazioni" what="Profilo, stile di scrittura, preferenze della chat e delle fonti." milestone="tappa 3 dell'ordine di costruzione" />;
}
