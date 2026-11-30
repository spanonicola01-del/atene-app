import { positionMatch, type PositionKind, type RuleOutcome } from "@macalegge/shared";
import { ArrowLeft, Info } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/auto-refresh";
import { CitationPill } from "@/components/citations";
import { Badge, type Tone } from "@/components/ui/badge";
import { RiskBadge } from "@/components/ui/risk-badge";
import { getRun } from "@/lib/review-store";
import { KIND_LABEL } from "@/lib/review-types";
import { getDocument } from "@/lib/store";

export const metadata = { title: "Esito della review" };
export const dynamic = "force-dynamic";

const OUTCOME: Record<RuleOutcome, { tone: Tone; label: string }> = {
  met: { tone: "success", label: "Soddisfatta" },
  not_met: { tone: "danger", label: "Non soddisfatta" },
  detected: { tone: "danger", label: "Rilevata" },
  not_detected: { tone: "success", label: "Non rilevata" },
  not_verifiable: { tone: "neutral", label: "Non verificabile" },
  pending: { tone: "neutral", label: "In attesa" },
};

function matchLabel(kind: PositionKind, outcomes: RuleOutcome[]) {
  const m = positionMatch(outcomes);
  const verb = kind === "not_acceptable" ? (m.positive === 1 ? "rilevata" : "rilevate") : (m.positive === 1 ? "soddisfatta" : "soddisfatte");
  const base = m.judged ? `${m.positive}/${m.judged} ${verb}` : "nessuna regola giudicata";
  return m.notVerifiable ? `${base} · ${m.notVerifiable} non ${m.notVerifiable === 1 ? "verificabile" : "verificabili"}` : base;
}

export default async function RunPage({ params }: { params: Promise<{ projectId: string; runId: string }> }) {
  const { projectId, runId } = await params;
  const run = await getRun(runId);
  if (!run || run.project_id !== projectId) notFound();
  const pb = run.playbook_snapshot;
  const busy = run.status === "pending" || run.status === "running";
  const docs = await Promise.all(run.document_ids.map(async (id) => (await getDocument(id))?.name ?? "documento eliminato"));

  return (
    <div className="mx-auto grid max-w-chat gap-6 px-4 py-8">
      <AutoRefresh active={busy} />
      <Link href={`/p/${projectId}/review`} className="inline-flex items-center gap-1 justify-self-start text-sm text-text-muted hover:text-text">
        <ArrowLeft className="h-4 w-4" aria-hidden /> Review
      </Link>
      <header className="grid gap-1">
        <h1 className="text-xl">{pb.name}</h1>
        <p className="text-sm text-text-muted">{docs.join(", ")}</p>
      </header>

      {busy && <p role="status" className="text-sm text-text-muted">Review in corso: l'esito compare qui appena è pronto.</p>}
      {run.status === "failed" && <p role="alert" className="text-sm text-danger">La review non è riuscita: {run.error}</p>}
      {run.judge === "extractive" && run.status === "done" && (
        <p className="flex items-start gap-2 rounded-lg bg-surface p-4 text-sm text-text-muted">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          Modalità di prova: per ogni regola ho trovato i passaggi del contratto da controllare, ma senza l'AI non posso dire se è rispettata. Gli esiti restano «non verificabili»: nessun giudizio è inventato.
        </p>
      )}

      {run.results.map((tr, i) => {
        const topic = pb.topics.find((t) => t.id === tr.topic_id);
        if (!topic) return null;
        const order = { starting: 0, fallback: 1, not_acceptable: 2 } as const;
        const positions = [...topic.positions].sort((a, b) => order[a.kind] - order[b.kind]);
        return (
          <section key={tr.topic_id} aria-labelledby={`t-${i}`} className="grid gap-3 rounded-lg border border-border bg-bg p-4 shadow-card">
            <div className="flex flex-wrap items-center gap-3">
              <h2 id={`t-${i}`} className="min-w-0 flex-1 text-base font-semibold">{String(i + 1).padStart(2, "0")} · {topic.name}</h2>
              <RiskBadge level={tr.risk} />
            </div>
            <p className="text-sm text-text-muted">{tr.reasoning}</p>
            {positions.map((p) => {
              const rules = tr.rules.filter((r) => r.position_id === p.id);
              return (
                <details key={p.id} className="group border-t border-border pt-3">
                  <summary className="flex cursor-pointer list-none items-center gap-2 text-sm">
                    <span className="text-text-muted transition-transform group-open:rotate-90" aria-hidden>›</span>
                    <span className="font-medium">{KIND_LABEL[p.kind]}</span>
                    <span className="text-text-muted">· {matchLabel(p.kind, rules.map((r) => r.outcome))}</span>
                  </summary>
                  <ul className="mt-3 grid gap-3">
                    {p.rules.map((rule) => {
                      const res = rules.find((r) => r.rule_id === rule.id);
                      const o = OUTCOME[res?.outcome ?? "pending"];
                      return (
                        <li key={rule.id} className="grid gap-1 pl-5 text-sm">
                          <div className="flex flex-wrap items-center gap-2"><Badge tone={o.tone}>{o.label}</Badge><span>{rule.text}</span></div>
                          {res && (
                            <p className="text-text-muted">
                              {res.reasoning}
                              {res.citations.map((c) => <CitationPill key={c.number} c={c} projectId={projectId} />)}
                            </p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </details>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
