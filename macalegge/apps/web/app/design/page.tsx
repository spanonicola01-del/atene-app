import type { RiskLevel } from "@macalegge/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/input";
import { RiskBadge } from "@/components/ui/risk-badge";

export const metadata = { title: "Componenti" };

const risks: RiskLevel[] = ["none", "medium", "high", "not_verifiable", "not_found", "pending"];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-3">
      <h2 className="text-xs font-semibold uppercase tracking-wide text-text-muted">{title}</h2>
      <div className="flex flex-wrap items-start gap-3">{children}</div>
    </section>
  );
}

export default function Design() {
  return (
    <main className="h-dvh overflow-y-auto">
      <div className="mx-auto grid max-w-page gap-8 px-4 py-8">
        <h1 className="text-xl">Componenti</h1>
        <Section title="Pulsanti">
          <Button>Avvia review</Button>
          <Button variant="secondary">Annulla</Button>
          <Button variant="ghost">Copia</Button>
          <Button variant="danger">Elimina chat</Button>
          <Button loading>Invio</Button>
          <Button disabled>Invia</Button>
          <Button size="sm">Piccolo</Button>
          <Button size="lg">Grande</Button>
        </Section>
        <Section title="Campi">
          <div className="w-72"><Field label="Nome del playbook" placeholder="Es. NDA, lato fornitore" /></div>
          <div className="w-72"><Field label="Email" defaultValue="avv.rossi@" error="Inserisci un indirizzo email completo." /></div>
        </Section>
        <Section title="Rischio">{risks.map((r) => <RiskBadge key={r} level={r} />)}</Section>
        <Section title="Badge">
          <Badge>In elaborazione</Badge><Badge tone="success">Pronto</Badge><Badge tone="danger">Errore</Badge>
          <Badge tone="accent">Sola lettura</Badge><Badge tone="warning">Non pubblicato</Badge>
        </Section>
        <Section title="Card">
          <Card className="w-80"><p className="font-medium">Pratica di prova</p><p className="text-sm text-text-muted">Locazioni · 1 file</p></Card>
        </Section>
      </div>
    </main>
  );
}
