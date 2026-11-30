"use client";
import { AlertCircle, ChevronDown, ExternalLink, Info, Paperclip, Send, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Message } from "@/lib/store";
import { altalexSearchUrl, cassazioneSearchUrl, splitCitations } from "@/lib/answer";
import { CitationList, CitationPill } from "./citations";
import { Button, IconButton } from "./ui/button";
import { Badge } from "./ui/badge";
import { SourcesPicker, useSources, type SourceInfo } from "./sources-picker";

export function ChatView({ projectId, chatId, initial, readyDocs, sources: available }: {
  projectId: string; chatId: string | null; initial: Message[]; readyDocs: number; sources: SourceInfo[];
}) {
  const { selected, toggle } = useSources(available);
  const router = useRouter();
  const [messages, setMessages] = useState(initial);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [panel, setPanel] = useState<{ msg: string; active?: number } | null>(null);
  const draftKey = `draft:${chatId ?? "new:" + projectId}`;
  const endRef = useRef<HTMLDivElement>(null);

  // la bozza resta se si cambia pagina o si ricarica
  useEffect(() => { try { setText(localStorage.getItem(draftKey) ?? ""); } catch {} }, [draftKey]);
  useEffect(() => { try { text ? localStorage.setItem(draftKey, text) : localStorage.removeItem(draftKey); } catch {} }, [text, draftKey]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [messages.length]);

  async function send() {
    const content = text.trim();
    if (!content || sending) return;
    setSending(true);
    setError(null);
    try {
      let id = chatId;
      if (!id) {
        const r = await fetch("/api/chats", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ projectId }) });
        if (!r.ok) throw new Error();
        id = (await r.json()).id as string;
      }
      const r = await fetch(`/api/chats/${id}/messages`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ content, idempotencyKey: crypto.randomUUID(), sources: selected }),
      });
      if (!r.ok) throw new Error();
      const { user, assistant } = (await r.json()) as { user: Message; assistant: Message };
      setMessages((m) => [...m, user, assistant]);
      setText("");
      try { localStorage.removeItem(draftKey); } catch {}
      if (!chatId) router.replace(`/p/${projectId}/chat/${id}`);
      else router.refresh();
    } catch {
      setError("Il messaggio non è stato inviato. Riprova.");
    } finally {
      setSending(false);
    }
  }

  const open = panel && messages.find((m) => m.id === panel.msg);

  return (
    <div className="flex h-full min-h-0">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto grid max-w-chat gap-6 px-4 py-8">
            {messages.length === 0 && (
              <div className="grid gap-2 py-10 text-center">
                <h1 className="text-xl">Cosa vuoi sapere su questa pratica?</h1>
                <p className="text-sm text-text-muted">
                  {readyDocs > 0
                    ? `Le risposte citano i ${readyDocs === 1 ? "passaggi dell'unico documento pronto" : `passaggi dei ${readyDocs} documenti pronti`}.`
                    : <>Nessun documento pronto. <Link className="text-accent underline" href={`/p/${projectId}/files`}>Carica un file</Link> per avere risposte citate.</>}
                </p>
              </div>
            )}
            {messages.map((m) => m.role === "user"
              ? <div key={m.id} className="grid max-w-[85%] justify-items-end gap-1 justify-self-end">
                  <div className="whitespace-pre-wrap rounded-lg bg-surface-2 px-4 py-3">{m.content}</div>
                  <ExternalSearches question={m.content} />
                </div>
              : <AssistantMessage key={m.id} m={m} projectId={projectId}
                  onSources={(active) => setPanel({ msg: m.id, active })}
                  // il focus su una citazione evidenzia la sua scheda solo se il pannello è già aperto:
                  // aprirlo al focus spostava la citazione sotto il mouse e il clic andava perso
                  onFocusCite={(n) => setPanel((p) => (p && p.msg === m.id ? { ...p, active: n } : p))} />)}
            <div ref={endRef} />
          </div>
        </div>

        <form className="mx-auto w-full max-w-chat px-4 pb-4" onSubmit={(e) => { e.preventDefault(); send(); }}>
          {error && <p role="alert" className="mb-2 flex items-center gap-2 text-sm text-danger"><AlertCircle className="h-4 w-4" aria-hidden />{error}</p>}
          <div className="grid gap-3 rounded-lg border border-border-input bg-bg p-3 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus">
            <label htmlFor="composer" className="sr-only">Scrivi la tua domanda</label>
            <textarea id="composer" rows={2} value={text} onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
              placeholder="Chiedi qualcosa sulla pratica o sulla giurisprudenza"
              className="resize-none bg-transparent text-base text-text outline-none placeholder:text-text-muted" />
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`/p/${projectId}/files`} className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-md px-3 text-sm hover:bg-surface-2">
                <Paperclip className="h-4 w-4" aria-hidden /> File
              </Link>
              <SourcesPicker available={available} selected={selected} toggle={toggle} />
              <Button type="submit" className="ml-auto" loading={sending} disabled={!text.trim()}>
                <Send className="h-4 w-4" aria-hidden /> Invia
              </Button>
            </div>
          </div>
        </form>
      </div>

      {open && (
        <aside aria-label="Elenco delle fonti" className="fixed inset-0 z-40 overflow-y-auto bg-surface p-4 lg:static lg:inset-auto lg:z-auto lg:w-panel lg:shrink-0 lg:border-l lg:border-border">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold">Fonti</h2>
            <IconButton label="Chiudi elenco fonti" onClick={() => setPanel(null)}><X className="h-4 w-4" /></IconButton>
          </div>
          <CitationList citations={open.citations} projectId={projectId} active={panel.active} />
        </aside>
      )}
    </div>
  );
}

function AssistantMessage({ m, projectId, onSources, onFocusCite }: {
  m: Message; projectId: string; onSources: (active?: number) => void; onFocusCite: (n: number) => void;
}) {
  const [steps, setSteps] = useState(false);
  const used = m.citations.filter((c) => c.used);
  const byNumber = new Map(m.citations.map((c) => [c.number, c]));
  const parts = splitCitations(m.content);
  return (
    <article className="grid gap-3">
      <button type="button" aria-expanded={steps} onClick={() => setSteps(!steps)}
        className="flex items-center gap-1 justify-self-start text-sm text-text-muted hover:text-text">
        <ChevronDown className={steps ? "h-4 w-4" : "h-4 w-4 -rotate-90"} aria-hidden /> Passi della ricerca
      </button>
      {steps && <ul className="ml-5 list-disc text-sm text-text-muted">{m.steps.map((s, i) => <li key={i}>{s}</li>)}</ul>}
      <div className="whitespace-pre-wrap font-serif text-reading">
        {parts.map((p, i) => {
          if (p.type === "text") return <span key={i}>{p.text}</span>;
          const c = byNumber.get(p.n);
          return c ? <CitationPill key={i} c={c} projectId={projectId} onSelect={onFocusCite} /> : null;
        })}
      </div>
      {!m.grounded && (
        <p className="flex items-start gap-2 text-sm text-text-muted">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          Questa risposta non si basa su nessuna fonte: non usarla senza verificarla.
        </p>
      )}
      {used.length > 0 && (
        <button type="button" onClick={() => onSources()} className="justify-self-start">
          <Badge tone="neutral" className="hover:bg-border">{String(m.citations.length).padStart(2, "0")} fonti</Badge>
        </button>
      )}
    </article>
  );
}

/** Apre la stessa domanda su siti esterni. Il testo della domanda va a quei siti: niente nomi o dati dei clienti. */
const EXTERNAL = [
  { label: "Cerca in Cassazione", site: "ItalGiure (Ministero della Giustizia)", url: cassazioneSearchUrl },
  { label: "Cerca anche su Altalex", site: "Altalex", url: altalexSearchUrl },
];
function ExternalSearches({ question }: { question: string }) {
  return (
    <div className="flex flex-wrap justify-end gap-x-4 gap-y-1">
      {EXTERNAL.map(({ label, site, url }) => {
        const href = url(question);
        return href && (
          <a key={label} href={href} target="_blank" rel="noopener noreferrer"
            title={`Il testo della domanda viene inviato a ${site}: non usarlo con nomi o dati dei clienti`}
            className="inline-flex items-center gap-1 text-xs text-text-muted hover:text-accent hover:underline">
            {label}<ExternalLink className="h-3 w-3" aria-hidden />
            <span className="sr-only">(sito esterno, si apre in una nuova scheda; il testo della domanda viene inviato a {site})</span>
          </a>
        );
      })}
    </div>
  );
}
