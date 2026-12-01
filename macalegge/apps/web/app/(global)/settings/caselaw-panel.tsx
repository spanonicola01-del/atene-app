"use client";
import { Database, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { SyncState } from "@/lib/caselaw/sync";
import { caseLawSyncState, startCaseLawSync } from "./caselaw-actions";

export interface CaseLawInfo {
  counts: { corte_costituzionale: number; giustizia_amministrativa: number; giustizia_sportiva: number } | null;
  last: { source: string; finished_at: string | null; added: number; note: string }[];
}

const when = (iso: string | null) => iso ? new Date(iso).toLocaleString("it-IT", { dateStyle: "short", timeStyle: "short" }) : "";
const NAMES: Record<string, string> = { corte: "Corte costituzionale", openga: "Giustizia amministrativa", coni: "CONI" };

export function CaseLawPanel({ info, initial }: { info: CaseLawInfo; initial: SyncState }) {
  const router = useRouter();
  const [s, setS] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // durante l'aggiornamento si rilegge lo stato ogni 5 secondi; alla fine si ricaricano i numeri
  useEffect(() => {
    if (!s.running) return;
    const t = setInterval(async () => {
      const next = await caseLawSyncState();
      if (!next) return;
      setS(next);
      if (!next.running) router.refresh();
    }, 5000);
    return () => clearInterval(t);
  }, [s.running, router]);

  const c = info.counts;
  return (
    <div className="grid gap-3">
      <p className="text-sm">
        {c ? <>Nell'archivio: <strong>{c.corte_costituzionale.toLocaleString("it-IT")}</strong> pronunce della Corte costituzionale,{" "}
          <strong>{c.giustizia_amministrativa.toLocaleString("it-IT")}</strong> provvedimenti della giustizia amministrativa,{" "}
          <strong>{c.giustizia_sportiva.toLocaleString("it-IT")}</strong> decisioni della giustizia sportiva.</>
          : "L'archivio non è raggiungibile in questo momento."}
      </p>
      <p className="text-sm text-text-muted">
        Dati aperti ufficiali dell'anno scorso e di quest'anno (Corte costituzionale, OpenGA, CONI). L'aggiornamento dura
        alcuni minuti e si può ripetere: le decisioni già presenti non si duplicano.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="secondary" disabled={s.running || pending}
          onClick={() => start(async () => {
            setError(null);
            const r = await startCaseLawSync();
            if (r.error) { setError(r.error); return; }
            setS((await caseLawSyncState()) ?? s);
          })}>
          <RefreshCw className={s.running ? "h-4 w-4 animate-spin" : "h-4 w-4"} aria-hidden />
          {s.running ? "Aggiornamento in corso…" : "Aggiorna l'archivio"}
        </Button>
      </div>
      <p role="status" aria-live="polite" className="text-sm text-text-muted">
        {s.running ? s.message : s.error ? `Ultimo aggiornamento con errori: ${s.error}` : s.message}
      </p>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {info.last.length > 0 && (
        <ul className="grid gap-1 text-sm text-text-muted">
          {info.last.map((l, i) => (
            <li key={i} className="flex items-center gap-2">
              <Database className="h-3.5 w-3.5 shrink-0" aria-hidden />
              {when(l.finished_at)} · {NAMES[l.source] ?? l.source} · {l.note.startsWith("non riuscito") ? l.note : `${l.added.toLocaleString("it-IT")} decisioni`}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
