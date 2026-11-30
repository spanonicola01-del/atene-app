import { PenLine } from "lucide-react";
import Link from "next/link";
import { NewDraft } from "@/components/new-draft";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { listDrafts, publishState } from "@/lib/draft-store";
import { DOCX } from "@/lib/process";
import { listDocuments } from "@/lib/store";

export const metadata = { title: "Stesura" };
export const dynamic = "force-dynamic";

const TAG = {
  not_published: { tone: "warning", label: "Non pubblicata" },
  unpublished_changes: { tone: "warning", label: "Modifiche non pubblicate" },
  published: { tone: "success", label: "Pubblicata" },
} as const;
const fmt = new Intl.DateTimeFormat("it-IT", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Rome" });

export default async function Drafting({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const drafts = await listDrafts(projectId);
  const wordDocs = (await listDocuments(projectId)).filter((d) => d.mime_type === DOCX && d.status === "ready").map((d) => ({ id: d.id, name: d.name }));
  return (
    <div className="mx-auto grid max-w-page gap-6 px-4 py-8">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="min-w-0 flex-1 text-xl">Stesura</h1>
        <NewDraft projectId={projectId} wordDocs={wordDocs} />
      </div>
      {drafts.length === 0 ? (
        <EmptyState icon={<PenLine />} title="Nessuna bozza in questa pratica">
          Parti da una pagina bianca o apri un file Word: ogni salvataggio resta nella cronologia.
        </EmptyState>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {drafts.map((d) => {
            const tag = TAG[publishState(d)];
            return (
              <li key={d.id}>
                <Link href={`/p/${projectId}/drafting/${d.id}`} className="block">
                  <Card className="grid gap-2 hover:bg-surface">
                    <p className="truncate font-medium">{d.name}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={tag.tone}>{tag.label}</Badge>
                      <span className="text-xs text-text-muted">Modificata {fmt.format(new Date(d.updated_at))}</span>
                    </div>
                  </Card>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-sm text-text-muted">Modelli di stesura dello studio, revisioni e commenti arrivano più avanti.</p>
    </div>
  );
}
