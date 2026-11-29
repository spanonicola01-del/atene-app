"use client";
import { Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "./ui/button";

export function Uploader({ projectId, pending }: { projectId: string; pending: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "ok" | "err"; text: string } | null>(null);

  // finché ci sono documenti in elaborazione la lista si aggiorna da sola
  useEffect(() => {
    if (!pending) return;
    const t = setInterval(() => router.refresh(), 1500);
    return () => clearInterval(t);
  }, [pending, router]);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setMsg(null);
    let ok = 0;
    const errors: string[] = [];
    for (const f of Array.from(files)) {
      const body = new FormData();
      body.set("projectId", projectId);
      body.set("file", f);
      const r = await fetch("/api/documents", { method: "POST", body });
      if (r.ok) ok++;
      else errors.push(`${f.name}: ${(await r.json().catch(() => ({}))).error ?? "caricamento non riuscito"}`);
    }
    setBusy(false);
    if (input.current) input.current.value = "";
    setMsg(errors.length ? { tone: "err", text: errors.join(" · ") } : { tone: "ok", text: ok === 1 ? "File caricato: è in elaborazione." : `${ok} file caricati: sono in elaborazione.` });
    router.refresh();
  }

  return (
    <div className="grid gap-2">
      {/* si usa dal pulsante qui sotto: etichettato per gli screen reader, fuori dall'ordine di tabulazione */}
      <input ref={input} id="upload" type="file" accept="application/pdf,text/plain,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" multiple className="sr-only"
        aria-label="Documenti da caricare" tabIndex={-1}
        onChange={(e) => upload(e.target.files)} />
      <Button onClick={() => input.current?.click()} loading={busy} className="justify-self-start">
        <Upload className="h-4 w-4" aria-hidden /> Carica documenti
      </Button>
      <p className="text-xs text-text-muted">PDF, Word (.docx) o testo, fino a 50 MB e 200 pagine.</p>
      {msg && <p role="status" className={msg.tone === "err" ? "text-sm text-danger" : "text-sm text-success"}>{msg.text}</p>}
    </div>
  );
}
