"use client";
import * as HoverCard from "@radix-ui/react-hover-card";
import { BookOpen, ExternalLink, FileText, Gavel } from "lucide-react";
import Link from "next/link";
import type { ChatCitation, Citation } from "@/lib/store";
import { cn } from "./ui/cn";

export const passageHref = (projectId: string, c: Citation) =>
  `/p/${projectId}/documents/${c.document_id}?page=${c.page}&start=${c.start}&end=${c.end}`;

const pillClass =
  "mx-0.5 inline-grid h-5 min-w-5 place-items-center rounded-pill bg-accent-soft px-1.5 align-[2px] font-sans text-xs font-medium leading-none text-accent no-underline hover:bg-accent hover:text-on-accent";

/** Numero inline: anteprima al passaggio del mouse o al focus. Documento: apre il passaggio; decisione: apre la fonte ufficiale. */
export function CitationPill({ c, projectId, onSelect }: { c: ChatCitation; projectId: string; onSelect?: (n: number) => void }) {
  const label = c.kind === "document" ? `Fonte ${c.number}: ${c.title}, pagina ${c.page}` : `Fonte ${c.number}: ${c.title}`;
  const trigger = c.kind === "document"
    ? <Link href={passageHref(projectId, c)} onFocus={() => onSelect?.(c.number)} aria-label={label} className={pillClass}>{c.number}</Link>
    : c.url
      ? <a href={c.url} target="_blank" rel="noopener noreferrer" onFocus={() => onSelect?.(c.number)} aria-label={`${label} (si apre in una nuova scheda)`} className={pillClass}>{c.number}</a>
      : <button type="button" onFocus={() => onSelect?.(c.number)} aria-label={label} className={pillClass}>{c.number}</button>;
  return (
    <HoverCard.Root openDelay={300} closeDelay={100}>
      <HoverCard.Trigger asChild>{trigger}</HoverCard.Trigger>
      <HoverCard.Portal>
        <HoverCard.Content side="top" sideOffset={6} collisionPadding={16}
          className="z-50 w-[360px] max-w-[calc(100vw-32px)] rounded-lg border border-border bg-bg p-4 shadow-pop">
          <PassagePreview c={c} />
        </HoverCard.Content>
      </HoverCard.Portal>
    </HoverCard.Root>
  );
}

function PassagePreview({ c }: { c: ChatCitation }) {
  const Icon = c.kind === "document" ? FileText : c.kind === "norm" ? BookOpen : Gavel;
  return (
    <div className="grid gap-2">
      <div className="flex items-center gap-2 text-sm text-text-muted">
        <span className="inline-grid h-5 min-w-5 place-items-center rounded-pill bg-accent-soft px-1.5 text-xs font-medium text-accent">{c.number}</span>
        <Icon className="h-4 w-4 shrink-0" aria-hidden />
        <span className="truncate" title={c.title}>{c.title}</span>
      </div>
      <p className="line-clamp-4 font-serif text-sm">«{c.passage}»</p>
      {c.kind === "document"
        ? <p className="text-xs text-text-muted">Pagina {c.page}</p>
        : c.kind === "norm"
          ? <p className="text-xs text-text-muted">{c.date ? `${c.date[0].toUpperCase()}${c.date.slice(1)} · ` : ""}{c.full_text_read ? "Testo vigente dell'articolo" : "Titolo dell'atto: testo non letto"}</p>
          : <p className="text-xs text-text-muted">
              {c.date ? `Depositata il ${c.date} · ` : ""}
              {c.headnote ? `Dalla massima n. ${c.headnote}` : c.full_text_read ? "Dal testo integrale" : "Dai dati di riepilogo pubblicati: testo integrale non letto"}
            </p>}
    </div>
  );
}

export function CitationList({ citations, projectId, active }: { citations: ChatCitation[]; projectId: string; active?: number }) {
  const used = citations.filter((c) => c.used);
  const extra = citations.filter((c) => !c.used);
  return (
    <div className="grid gap-5">
      <Section title="Usate nella risposta" items={used} projectId={projectId} active={active} />
      {extra.length > 0 && <Section title="Trovate, anche pertinenti" items={extra} projectId={projectId} active={active} />}
    </div>
  );
}

function Section({ title, items, projectId, active }: { title: string; items: ChatCitation[]; projectId: string; active?: number }) {
  return (
    <section className="grid gap-3">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-text-muted">{title}</h3>
      {items.map((c) => (
        <article key={c.number} id={`cite-${c.number}`}
          className={cn("grid gap-2 rounded-lg border bg-bg p-4", active === c.number ? "border-2 border-accent" : "border-border")}>
          <PassagePreview c={c} />
          {c.kind === "document" ? (
            <Link href={passageHref(projectId, c)} className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline">
              Apri al passaggio <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </Link>
          ) : c.url ? (
            <a href={c.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline">
              Apri la fonte ufficiale <ExternalLink className="h-3.5 w-3.5" aria-hidden /><span className="sr-only">(si apre in una nuova scheda)</span>
            </a>
          ) : null}
        </article>
      ))}
    </section>
  );
}
