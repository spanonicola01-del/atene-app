import { Plus, Scale } from "lucide-react";
import Link from "next/link";
import { RunDialog } from "@/components/run-dialog";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { AutoRefresh } from "@/components/auto-refresh";
import { listPlaybooks, listRuns } from "@/lib/review-store";
import { listDocuments } from "@/lib/store";

export const metadata = { title: "Review" };
export const dynamic = "force-dynamic";

const STATUS = {
  pending: { tone: "neutral", label: "In coda" },
  running: { tone: "neutral", label: "In corso" },
  done: { tone: "success", label: "Completata" },
  failed: { tone: "danger", label: "Non riuscita" },
} as const;
const fmt = new Intl.DateTimeFormat("it-IT", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Rome" });

export default async function ReviewPage({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const playbooks = await listPlaybooks();
  const runs = await listRuns(projectId);
  const docs = (await listDocuments(projectId)).map((d) => ({ id: d.id, name: d.name, ready: d.status === "ready", pages: d.page_count }));
  const docName = new Map(docs.map((d) => [d.id, d.name]));
  const back = encodeURIComponent(`/p/${projectId}/review`);

  return (
    <div className="mx-auto grid max-w-page gap-8 px-4 py-8">
      <AutoRefresh active={runs.some((r) => r.status === "pending" || r.status === "running")} />
      <section className="grid gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="min-w-0 flex-1 text-xl">Review</h1>
          <Link href={`/templates/playbooks/new?back=${back}`} className="inline-flex h-10 items-center gap-2 rounded-md border border-border bg-surface px-4 text-sm font-medium hover:bg-surface-2">
            <Plus className="h-4 w-4" aria-hidden /> Nuovo playbook
          </Link>
        </div>
        {playbooks.length === 0 ? (
          <EmptyState icon={<Scale />} title="Nessun playbook">
            Un playbook dice cosa lo studio accetta e cosa no per un tipo di contratto. Creane uno per avviare la prima review.
          </EmptyState>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {playbooks.map((p) => (
              <li key={p.id}>
                <Card className="grid h-full gap-3">
                  <div className="grid gap-1">
                    <p className="font-medium">{p.name}</p>
                    <p className="text-sm text-text-muted">{p.topics.length} {p.topics.length === 1 ? "tema" : "temi"}{p.practice_area ? ` · ${p.practice_area}` : ""}</p>
                  </div>
                  <div className="mt-auto flex items-center gap-2">
                    <RunDialog projectId={projectId} playbookId={p.id} playbookName={p.name} docs={docs} />
                    <Link href={`/templates/playbooks/${p.id}?back=${back}`} className="inline-flex h-8 items-center rounded-md px-3 text-sm hover:bg-surface-2">Modifica</Link>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="grid gap-3">
        <h2 className="text-lg">Review eseguite</h2>
        {runs.length === 0 ? (
          <p className="text-sm text-text-muted">Nessuna review in questa pratica.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-text-muted">
                <tr className="border-b border-border">
                  <th scope="col" className="px-4 py-2 font-semibold">Playbook</th>
                  <th scope="col" className="px-4 py-2 font-semibold">Documenti</th>
                  <th scope="col" className="px-4 py-2 font-semibold">Stato</th>
                  <th scope="col" className="px-4 py-2 font-semibold">Data</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id} className="border-b border-border last:border-0 hover:bg-surface">
                    <td className="px-4 py-3">
                      <Link href={`/p/${projectId}/review/${r.id}`} className="font-medium hover:underline">{r.playbook_snapshot.name}</Link>
                    </td>
                    <td className="max-w-[240px] truncate px-4 py-3 text-text-muted">{r.document_ids.map((id) => docName.get(id) ?? "documento eliminato").join(", ")}</td>
                    <td className="px-4 py-3"><Badge tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Badge></td>
                    <td className="whitespace-nowrap px-4 py-3 text-text-muted">{fmt.format(new Date(r.created_at))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
