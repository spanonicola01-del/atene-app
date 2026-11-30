import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDocument, getPages } from "@/lib/store";
import { ScrollToMark } from "@/components/scroll-to-mark";

export default async function DocumentViewer({ params, searchParams }: {
  params: Promise<{ projectId: string; docId: string }>;
  searchParams: Promise<{ page?: string; start?: string; end?: string }>;
}) {
  const { projectId, docId } = await params;
  const q = await searchParams;
  const doc = await getDocument(docId);
  if (!doc || doc.project_id !== projectId) notFound();
  const pages = await getPages(docId);
  const hl = { page: Number(q.page), start: Number(q.start), end: Number(q.end) };
  const valid = (t: string) => Number.isInteger(hl.page) && Number.isInteger(hl.start) && Number.isInteger(hl.end)
    && hl.start >= 0 && hl.end > hl.start && hl.end <= t.length;

  return (
    <div className="min-h-full bg-surface">
      <div className="sticky top-0 z-10 flex h-header items-center gap-3 border-b border-border bg-bg px-4">
        <Link href={`/p/${projectId}/files`} className="inline-flex items-center gap-1 text-sm text-text-muted hover:text-text">
          <ArrowLeft className="h-4 w-4" aria-hidden /> File
        </Link>
        <h1 className="min-w-0 flex-1 truncate text-sm font-medium">{doc.name}</h1>
        <span className="text-sm text-text-muted">{pages.length} pagine</span>
      </div>
      <div className="mx-auto grid max-w-[794px] gap-6 px-4 py-6">
        <p className="text-xs text-text-muted">Vista testo del documento. La vista con l'impaginazione originale del PDF arriva più avanti.</p>
        {pages.map((p) => (
          <section key={p.page} aria-label={`Pagina ${p.page}`} className="rounded-md bg-bg p-8 shadow-card">
            <p className="mb-4 text-xs text-text-muted">Pagina {p.page} di {pages.length}</p>
            <div className="whitespace-pre-wrap font-serif text-reading">
              {p.page === hl.page && valid(p.text) ? (
                <>
                  {p.text.slice(0, hl.start)}
                  <mark id="passage" className="rounded-sm bg-highlight px-0.5 text-text">{p.text.slice(hl.start, hl.end)}</mark>
                  {p.text.slice(hl.end)}
                </>
              ) : p.text}
            </div>
          </section>
        ))}
      </div>
      <ScrollToMark />
    </div>
  );
}
