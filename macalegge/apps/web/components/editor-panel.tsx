"use client";
import * as Tabs from "@radix-ui/react-tabs";
import { Download, Eye, Pin, PinOff, RotateCcw, Sparkles } from "lucide-react";
import { useState } from "react";
import type { DraftVersion } from "@/lib/draft-store";
import { Badge } from "./ui/badge";
import { Button, IconButton } from "./ui/button";

const LABEL: Record<DraftVersion["label"], string> = {
  starting_point: "Punto di partenza", manual: "Salvata", autosave: "Salvataggio automatico",
  restored: "Ripristinata", before_restore: "Prima del ripristino",
};
const fmt = new Intl.DateTimeFormat("it-IT", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Rome" });

export function EditorPanel({ draftId, versions, current, published, readOnly, selectionWords, onRestore, onPin, onPreview, aiEnabled, onAsk }: {
  draftId: string; versions: DraftVersion[]; current: number; published: number | null; readOnly: boolean; selectionWords: number;
  onRestore: (n: number) => void; onPin: (n: number, pinned: boolean) => void; onPreview: (v: DraftVersion) => void;
  aiEnabled: boolean; onAsk: (instruction: string) => Promise<string | null>; // restituisce un errore o null
}) {
  const [tab, setTab] = useState("history");
  const [ask, setAsk] = useState("");
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  async function submitAsk() {
    setAsking(true); setAskError(null);
    const err = await onAsk(ask);
    setAsking(false);
    if (err) setAskError(err); else setAsk("");
  }
  const sorted = [...versions].sort((a, b) => b.number - a.number);
  return (
    <Tabs.Root value={tab} onValueChange={setTab} className="flex h-full flex-col">
      <Tabs.List aria-label="Pannello dell'editor" className="flex border-b border-border px-2">
        {[["history", "Cronologia"], ["chat", "Chat"]].map(([v, l]) => (
          <Tabs.Trigger key={v} value={v}
            className="h-11 border-b-2 border-transparent px-3 text-sm text-text-muted data-[state=active]:border-accent data-[state=active]:font-medium data-[state=active]:text-text">
            {l}
          </Tabs.Trigger>
        ))}
      </Tabs.List>

      <Tabs.Content value="history" className="min-h-0 flex-1 overflow-y-auto p-3 data-[state=inactive]:hidden">
        <ul className="grid gap-2" aria-label="Versioni">
          {sorted.map((v) => (
            <li key={v.number} className="grid gap-1 rounded-md border border-border bg-bg p-3">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium">{v.number === current ? "Versione corrente" : `Versione ${v.number}`}</span>
                {v.number === published && <Badge tone="success">Pubblicata</Badge>}
                {v.pinned && <Badge tone="accent">Fissata</Badge>}
              </div>
              <p className="text-xs text-text-muted">{LABEL[v.label]} · {fmt.format(new Date(v.created_at))}</p>
              <div className="flex gap-1">
                <IconButton label={`Visualizza la versione ${v.number}`} onClick={() => onPreview(v)}><Eye className="h-4 w-4" /></IconButton>
                {v.number !== current && (
                  <IconButton label={`Ripristina la versione ${v.number}`} disabled={readOnly} onClick={() => onRestore(v.number)}><RotateCcw className="h-4 w-4" /></IconButton>
                )}
                <a href={`/api/drafts/${draftId}/docx?version=${v.number}`} aria-label={`Scarica la versione ${v.number}`} title="Scarica"
                  className="grid h-8 w-8 place-items-center rounded-md hover:bg-surface-2"><Download className="h-4 w-4" /></a>
                {v.label !== "starting_point" && (
                  <IconButton label={v.pinned ? `Non fissare la versione ${v.number}` : `Fissa la versione ${v.number}`} onClick={() => onPin(v.number, !v.pinned)}>
                    {v.pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
                  </IconButton>
                )}
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-text-muted">Si tengono le ultime 20 versioni, il punto di partenza, la versione pubblicata e quelle fissate.</p>
      </Tabs.Content>

      <Tabs.Content value="chat" className="grid min-h-0 flex-1 content-start gap-3 overflow-y-auto p-3 data-[state=inactive]:hidden">
        {selectionWords > 0 && <Badge tone="accent" className="justify-self-start">Testo selezionato · {selectionWords} {selectionWords === 1 ? "parola" : "parole"}</Badge>}
        <div className="grid gap-2 rounded-md bg-surface p-3 text-sm text-text-muted">
          <p className="flex items-center gap-2 font-medium text-text"><Sparkles className="h-4 w-4" aria-hidden /> Modifiche con l'AI</p>
          <p>Seleziona una clausola e chiedi, per esempio, «rendila più favorevole al conduttore»: l'AI cambia solo quel passaggio. Ctrl+Z annulla.</p>
          {!aiEnabled && <p>Non attiva: serve la chiave di Anthropic oppure, per le prove con documenti inventati, Gemini o GitHub Models.</p>}
        </div>
        <label htmlFor="editor-ask" className="sr-only">Cosa cambiare nel passaggio selezionato</label>
        <textarea id="editor-ask" rows={3} value={ask} onChange={(e) => setAsk(e.target.value)} disabled={!aiEnabled || readOnly || asking}
          placeholder={aiEnabled ? "Es. rendi il preavviso di sei mesi" : "Disponibile con la chiave API"}
          className="rounded-md border border-border-input bg-bg px-3 py-2 text-sm disabled:bg-surface" />
        {askError && <p role="alert" className="text-sm text-danger">{askError}</p>}
        <Button className="justify-self-end" loading={asking} disabled={!aiEnabled || readOnly || !ask.trim() || selectionWords === 0} onClick={submitAsk}>
          Modifica la selezione
        </Button>
      </Tabs.Content>
    </Tabs.Root>
  );
}
