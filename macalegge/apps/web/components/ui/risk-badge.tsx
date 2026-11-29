import { AlertTriangle, CheckCircle2, HelpCircle, Loader2, OctagonAlert, SearchX } from "lucide-react";
import type { RiskLevel } from "@macalegge/shared";
import { Badge, type Tone } from "./badge";

const map: Record<RiskLevel, { tone: Tone; label: string; Icon: typeof CheckCircle2; dashed?: boolean }> = {
  none: { tone: "success", label: "Nessun rischio", Icon: CheckCircle2 },
  medium: { tone: "warning", label: "Rischio medio", Icon: AlertTriangle },
  high: { tone: "danger", label: "Rischio alto", Icon: OctagonAlert },
  not_verifiable: { tone: "neutral", label: "Non verificabile", Icon: HelpCircle },
  not_found: { tone: "neutral", label: "Non trovato", Icon: SearchX, dashed: true },
  pending: { tone: "neutral", label: "In corso", Icon: Loader2 },
};

/** Colore + icona + testo: il colore non è mai l'unica informazione. */
export function RiskBadge({ level }: { level: RiskLevel }) {
  const { tone, label, Icon, dashed } = map[level];
  return (
    <Badge tone={tone} dashed={dashed} icon={<Icon className={level === "pending" ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} aria-hidden />}>
      {label}
    </Badge>
  );
}
