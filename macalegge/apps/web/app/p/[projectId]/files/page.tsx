import { FileText, FolderOpen } from "lucide-react";
import Link from "next/link";
import { Uploader } from "@/components/uploader";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { listDocuments, type DocStatus } from "@/lib/store";

export const metadata = { title: "File di progetto" };

const status: Record<DocStatus, { tone: "neutral" | "success" | "danger"; label: string }> = {
  uploaded: { tone: "neutral", label: "In coda" },
  processing: { tone: "neutral", label: "In elaborazione" },
  ready: { tone: "success", label: "Pronto" },
  failed: { tone: "danger", label: "Errore" },
};

const fmt = new Intl.DateTimeFormat("it-IT", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Rome" });
const size = (b: number) => (b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} kB`);

export default async function Files({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const docs = await listDocuments(projectId);
  const pending = docs.some((d) => d.status === "uploaded" || d.status === "processing");
  return (
    <div className="mx-auto grid max-w-page gap-6 px-4 py-8">
      <div className="grid gap-4 sm:flex sm:items-start sm:justify-between">
        <h1 className="text-xl">File di progetto</h1>
        <Uploader projectId={projectId} pending={pending} />
      </div>
      {docs.length === 0 ? (
        <EmptyState icon={<FolderOpen />} title="Nessun file in questa pratica">
          Carica contratti, atti e corrispondenza: la chat risponderà citandone i passaggi.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {docs.map((d) => (
            <li key={d.id} className="flex min-h-11 flex-wrap items-center gap-3 px-4 py-2">
              <FileText className="h-5 w-5 shrink-0 text-text-muted" aria-hidden />
              {d.status === "ready"
                ? <Link href={`/p/${projectId}/documents/${d.id}`} className="min-w-0 flex-1 truncate font-medium hover:underline">{d.name}</Link>
                : <span className="min-w-0 flex-1 truncate">{d.name}</span>}
              <Badge tone={status[d.status].tone}>{status[d.status].label}</Badge>
              <span className="text-sm text-text-muted">{d.page_count ? `${d.page_count} pag. · ` : ""}{size(d.size_bytes)}</span>
              <span className="text-sm text-text-muted">{fmt.format(new Date(d.created_at))}</span>
              {d.error && <p className="w-full text-sm text-danger">{d.error}</p>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
