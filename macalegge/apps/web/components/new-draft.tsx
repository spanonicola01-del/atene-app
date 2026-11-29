"use client";
import * as Dialog from "@radix-ui/react-dialog";
import { FilePlus2, FileText, FolderOpen, Upload, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button, IconButton } from "./ui/button";

export function NewDraft({ projectId, wordDocs }: { projectId: string; wordDocs: { id: string; name: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pickFile, setPickFile] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function done(r: Response) {
    setBusy(false);
    if (!r.ok) return setError((await r.json().catch(() => ({}))).error ?? "La bozza non è stata creata. Riprova.");
    router.push(`/p/${projectId}/drafting/${(await r.json()).id}`);
  }
  const json = (body: object) => {
    setBusy(true); setError(null);
    return fetch("/api/drafts", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ projectId, ...body }) }).then(done);
  };
  const upload = (f?: File) => {
    if (!f) return;
    setBusy(true); setError(null);
    const body = new FormData(); body.set("projectId", projectId); body.set("file", f);
    return fetch("/api/drafts", { method: "POST", body }).then(done);
  };

  const Option = ({ icon, title, text, onClick }: { icon: React.ReactNode; title: string; text: string; onClick: () => void }) => (
    <button type="button" onClick={onClick} disabled={busy}
      className="flex items-start gap-3 rounded-md border border-border p-3 text-left hover:bg-surface disabled:opacity-50">
      <span className="mt-0.5 text-text-muted" aria-hidden>{icon}</span>
      <span><span className="block text-sm font-medium">{title}</span><span className="block text-sm text-text-muted">{text}</span></span>
    </button>
  );

  return (
    <Dialog.Root open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setError(null); setPickFile(false); } }}>
      <Dialog.Trigger asChild><Button><FilePlus2 className="h-4 w-4" aria-hidden /> Nuova bozza</Button></Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-overlay opacity-50" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 grid max-h-[85dvh] w-[calc(100vw-32px)] max-w-[480px] -translate-x-1/2 -translate-y-1/2 gap-3 overflow-y-auto rounded-lg bg-bg p-6 shadow-sheet" aria-describedby={undefined}>
          <div className="flex items-center gap-2">
            <Dialog.Title className="flex-1 text-lg">Nuova bozza</Dialog.Title>
            <Dialog.Close asChild><IconButton label="Chiudi"><X className="h-4 w-4" /></IconButton></Dialog.Close>
          </div>
          {!pickFile ? (
            <>
              <Option icon={<FilePlus2 className="h-5 w-5" />} title="Bozza vuota" text="Una pagina bianca." onClick={() => json({ source: "empty" })} />
              <Option icon={<Upload className="h-5 w-5" />} title="Carica un file Word" text="Apri un .docx dal computer come nuova bozza." onClick={() => input.current?.click()} />
              <Option icon={<FolderOpen className="h-5 w-5" />} title="Dai file della pratica" text={wordDocs.length ? `${wordDocs.length} file Word disponibili.` : "Nessun file Word nella pratica."} onClick={() => setPickFile(true)} />
              <input ref={input} type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" className="sr-only"
                onChange={(e) => upload(e.target.files?.[0])} aria-label="File Word da aprire" tabIndex={-1} />
            </>
          ) : (
            <ul className="grid gap-1" aria-label="File Word della pratica">
              {wordDocs.length === 0 && <li className="text-sm text-text-muted">Nessun file Word nella pratica. Caricalo da «File di progetto».</li>}
              {wordDocs.map((d) => (
                <li key={d.id}>
                  <button type="button" disabled={busy} onClick={() => json({ source: "document", documentId: d.id })}
                    className="flex min-h-11 w-full items-center gap-3 rounded-md px-2 text-left text-sm hover:bg-surface-2">
                    <FileText className="h-4 w-4 shrink-0 text-text-muted" aria-hidden /><span className="truncate">{d.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {busy && <p role="status" className="text-sm text-text-muted">Apertura della bozza…</p>}
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
