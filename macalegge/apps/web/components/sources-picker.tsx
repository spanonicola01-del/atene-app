"use client";
import { ChevronDown, ExternalLink, Landmark } from "lucide-react";
import { useEffect, useId, useState } from "react";

export type SourceKey = "docs" | "normativa" | "corte_costituzionale" | "giustizia_amministrativa" | "giustizia_sportiva";
export interface SourceInfo { key: SourceKey; label: string; count: number; unit: string; note?: string }

const STORE = "macalegge:sources";
const FIGC = "https://www.figc.it/category/Corte-Federale-d%E2%80%99Appello";

/** Fonti scelte, ricordate nel browser tra chat e pratiche. All'inizio: tutte quelle che hanno contenuti. */
export function useSources(available: SourceInfo[]) {
  const [selected, setSelected] = useState<SourceKey[]>(() => available.filter((s) => s.count !== 0).map((s) => s.key));
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? "null") as SourceKey[] | null;
      if (Array.isArray(saved)) setSelected(saved.filter((k) => available.some((s) => s.key === k)));
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const toggle = (k: SourceKey) => setSelected((cur) => {
    const next = cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k];
    try { localStorage.setItem(STORE, JSON.stringify(next)); } catch {}
    return next;
  });
  return { selected, toggle };
}

export function SourcesPicker({ available, selected, toggle }: { available: SourceInfo[]; selected: SourceKey[]; toggle: (k: SourceKey) => void }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const active = available.filter((s) => selected.includes(s.key));
  return (
    <div className="relative">
      <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}
        className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-md border border-border bg-surface px-3 text-sm hover:bg-surface-2">
        <Landmark className="h-4 w-4" aria-hidden />
        Fonti{active.length ? ` · ${active.length}` : ": nessuna"}
        <ChevronDown className={open ? "h-4 w-4 rotate-180" : "h-4 w-4"} aria-hidden />
      </button>
      {open && (
        <div id={id} className="fixed inset-x-4 bottom-28 z-30 grid gap-1 rounded-lg border border-border bg-bg p-3 shadow-pop sm:absolute sm:inset-x-auto sm:bottom-10 sm:left-0 sm:w-[320px]">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-text-muted">Dove cercare</p>
          {available.map((s) => (
            <label key={s.key} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 hover:bg-surface-2">
              <input type="checkbox" className="h-4 w-4 accent-[var(--color-accent)]" checked={selected.includes(s.key)} onChange={() => toggle(s.key)} />
              <span className="grid flex-1">
                <span className="text-sm">{s.label}</span>
                <span className="text-xs text-text-muted">{s.count < 0 ? "" : s.count ? `${s.count.toLocaleString("it-IT")} ${s.unit}` : `nessun ${s.unit === "documenti pronti" ? "documento pronto" : "dato nell'indice"}`}{s.note ? `${s.count < 0 ? "" : " · "}${s.note}` : ""}</span>
              </span>
            </label>
          ))}
          <p className="mt-1 px-2 text-xs text-text-muted">
            FIGC: le decisioni non sono pubblicate come dato aperto.{" "}
            <a href={FIGC} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 text-accent underline">
              Pagina ufficiale<ExternalLink className="h-3 w-3" aria-hidden /><span className="sr-only">(si apre in una nuova scheda)</span>
            </a>
          </p>
        </div>
      )}
    </div>
  );
}
