"use client";
import * as Dialog from "@radix-ui/react-dialog";
import { FileText, Play, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, IconButton } from "./ui/button";

export interface DocOption { id: string; name: string; ready: boolean; pages: number | null }

export function RunDialog({ projectId, playbookId, playbookName, docs }: {
  projectId: string; playbookId: string; playbookName: string; docs: DocOption[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  async function start() {
    setBusy(true);
    setError(null);
    const r = await fetch("/api/reviews", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ projectId, playbookId, documentIds: picked }),
    });
    setBusy(false);
    if (!r.ok) return setError((await r.json().catch(() => ({}))).error ?? "La review non è partita. Riprova.");
    const run = await r.json();
    setOpen(false);
    router.push(`/p/${projectId}/review/${run.id}`);
  }

  return (
    <Dialog.Root open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setPicked([]); setError(null); } }}>
      <Dialog.Trigger asChild>
        <Button size="sm"><Play className="h-4 w-4" aria-hidden /> Avvia</Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-overlay opacity-50" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 grid max-h-[85dvh] w-[calc(100vw-32px)] max-w-[480px] -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-lg bg-bg p-6 shadow-sheet">
          <div className="flex items-start gap-2">
            <div className="flex-1">
              <Dialog.Title className="text-lg">Scegli i documenti da controllare</Dialog.Title>
              <Dialog.Description className="text-sm text-text-muted">Playbook: {playbookName}. Più file insieme danno un solo esito.</Dialog.Description>
            </div>
            <Dialog.Close asChild><IconButton label="Chiudi"><X className="h-4 w-4" /></IconButton></Dialog.Close>
          </div>
          {docs.length === 0 ? (
            <p className="text-sm text-text-muted">Nessun documento in questa pratica. <Link className="text-accent underline" href={`/p/${projectId}/files`}>Carica un contratto</Link>.</p>
          ) : (
            <ul className="grid gap-1" aria-label="Documenti">
              {docs.map((d) => (
                <li key={d.id}>
                  <label className={`flex min-h-11 items-center gap-3 rounded-md px-2 ${d.ready ? "cursor-pointer hover:bg-surface-2" : "opacity-50"}`}>
                    <input type="checkbox" className="h-4 w-4 accent-[var(--color-accent)]" disabled={!d.ready}
                      checked={picked.includes(d.id)} onChange={() => toggle(d.id)} />
                    <FileText className="h-4 w-4 shrink-0 text-text-muted" aria-hidden />
                    <span className="min-w-0 flex-1 truncate text-sm">{d.name}</span>
                    <span className="text-xs text-text-muted">{d.ready ? (d.pages ? `${d.pages} pag.` : "") : "non pronto"}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <div className="flex items-center gap-2">
            <span className="flex-1 text-sm text-text-muted" aria-live="polite">{picked.length ? `${picked.length} selezionati` : ""}</span>
            <Button onClick={start} loading={busy} disabled={picked.length === 0}>Avvia la review</Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
