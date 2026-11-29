"use client";
import { AlertCircle, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { KIND_LABEL, PlaybookInput, type PlaybookInputT, type Position, type Topic } from "@/lib/review-types";
import { Button, IconButton } from "./ui/button";
import { Field } from "./ui/input";

const uid = () => crypto.randomUUID();
const newTopic = (): Topic => ({
  id: uid(), name: "",
  positions: [
    { id: uid(), kind: "starting", ideal_language: null, rules: [{ id: uid(), text: "" }] },
    { id: uid(), kind: "not_acceptable", ideal_language: null, rules: [{ id: uid(), text: "" }] },
  ],
});
const EMPTY: PlaybookInputT = { name: "", description: null, practice_area: null, topics: [newTopic()] };

/** Traduce il percorso di un errore in "Tema 2 · Posizione di partenza · Regola 1". */
function where(path: PropertyKey[], pb: PlaybookInputT): string {
  const parts: string[] = [];
  if (path[0] === "name") return "Nome del playbook";
  if (path[0] === "topics" && typeof path[1] === "number") {
    const t = pb.topics[path[1]];
    parts.push(`Tema ${path[1] + 1}${t?.name ? ` (${t.name})` : ""}`);
    if (path[2] === "name") parts.push("nome");
    if (path[2] === "positions" && typeof path[3] === "number") {
      const p = t?.positions[path[3]];
      if (p) parts.push(KIND_LABEL[p.kind]);
      if (path[4] === "rules" && typeof path[5] === "number") parts.push(`regola ${path[5] + 1}`);
    }
  }
  return parts.join(" · ") || "Playbook";
}

export function PlaybookEditor({ initial, id, updatedAt, backHref }: {
  initial?: PlaybookInputT; id?: string; updatedAt?: string; backHref: string;
}) {
  const router = useRouter();
  const [pb, setPb] = useState<PlaybookInputT>(initial ?? EMPTY);
  const [version, setVersion] = useState(updatedAt);
  const [saving, setSaving] = useState(false);
  const [issues, setIssues] = useState<string[]>([]);
  const [conflict, setConflict] = useState(false);
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const update = (fn: (draft: PlaybookInputT) => void) => {
    setPb((cur) => { const next = structuredClone(cur); fn(next); return next; });
    setDirty(true);
    setSaved(false);
  };

  async function save() {
    const parsed = PlaybookInput.safeParse(pb);
    if (!parsed.success) {
      setIssues(parsed.error.issues.map((i) => `${where(i.path, pb)}: ${i.message}`));
      return;
    }
    setIssues([]);
    setSaving(true);
    const r = id
      ? await fetch(`/api/playbooks/${id}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ playbook: parsed.data, updated_at: version }) })
      : await fetch("/api/playbooks", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(parsed.data) });
    setSaving(false);
    if (r.status === 409) return setConflict(true);
    if (!r.ok) return setIssues([(await r.json().catch(() => ({}))).error ?? "Salvataggio non riuscito. Riprova."]);
    const out = await r.json();
    setDirty(false);
    setSaved(true);
    setVersion(out.updated_at);
    // la versione nuova arriva già nella risposta: niente ricaricamento, che ricreerebbe l'editor e cancellerebbe la conferma
    if (!id) router.replace(`/templates/playbooks/${out.id}?back=${encodeURIComponent(backHref)}`);
  }

  return (
    <div className="mx-auto grid max-w-chat gap-6 px-4 py-8">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="min-w-0 flex-1 text-xl">{id ? "Modifica playbook" : "Nuovo playbook"}</h1>
        <Button variant="ghost" onClick={() => router.push(backHref)}>Indietro</Button>
        <Button onClick={save} loading={saving}>Salva</Button>
      </div>
      {saved && <p role="status" className="text-sm text-success">Playbook salvato.</p>}
      {conflict && (
        <div role="alert" className="grid gap-2 rounded-lg border border-warning bg-warning-soft p-4 text-sm">
          <p className="font-medium text-warning">Il playbook è stato modificato altrove mentre lo stavi modificando.</p>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => location.reload()}>Carica la versione nuova</Button>
            <Button size="sm" variant="secondary" onClick={() => setConflict(false)}>Continua a modificare</Button>
          </div>
        </div>
      )}
      {issues.length > 0 && (
        <div role="alert" className="grid gap-1 rounded-lg border border-danger bg-danger-soft p-4 text-sm text-danger">
          <p className="flex items-center gap-2 font-medium"><AlertCircle className="h-4 w-4" aria-hidden /> Da correggere prima di salvare:</p>
          <ul className="ml-6 list-disc">{issues.map((i, k) => <li key={k}>{i}</li>)}</ul>
        </div>
      )}

      <Field label="Nome del playbook" value={pb.name} placeholder="Es. NDA reciproco, lato fornitore"
        onChange={(e) => update((d) => { d.name = e.target.value; })} />
      <div className="grid gap-1">
        <label htmlFor="pb-desc" className="text-sm font-medium">Descrizione <span className="font-normal text-text-muted">(facoltativa)</span></label>
        <textarea id="pb-desc" rows={2} value={pb.description ?? ""}
          onChange={(e) => update((d) => { d.description = e.target.value || null; })}
          className="rounded-md border border-border-input bg-bg px-3 py-2 text-base" />
      </div>

      <section className="grid gap-4" aria-label="Temi">
        <h2 className="text-lg">Temi</h2>
        <p className="text-sm text-text-muted">Un tema per ogni clausola che negoziate. Scrivete regole verificabili: «il preavviso è di almeno 30 giorni», non «il preavviso è ragionevole».</p>
        {pb.topics.map((t, ti) => (
          <TopicCard key={t.id} topic={t} index={ti}
            onChange={(fn) => update((d) => fn(d.topics[ti]))}
            onRemove={pb.topics.length > 1 ? () => update((d) => { d.topics.splice(ti, 1); }) : undefined} />
        ))}
        <Button variant="secondary" className="justify-self-start" onClick={() => update((d) => { d.topics.push(newTopic()); })}>
          <Plus className="h-4 w-4" aria-hidden /> Aggiungi tema
        </Button>
      </section>
    </div>
  );
}

function TopicCard({ topic, index, onChange, onRemove }: {
  topic: Topic; index: number; onChange: (fn: (t: Topic) => void) => void; onRemove?: () => void;
}) {
  const order = { starting: 0, fallback: 1, not_acceptable: 2 } as const;
  const sorted = topic.positions.map((p, i) => ({ p, i })).sort((a, b) => order[a.p.kind] - order[b.p.kind]);
  return (
    <article className="grid gap-4 rounded-lg border border-border bg-bg p-4 shadow-card">
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <Field label={`Tema ${String(index + 1).padStart(2, "0")}`} value={topic.name} placeholder="Es. Durata, Recesso, Riservatezza"
            onChange={(e) => onChange((t) => { t.name = e.target.value; })} />
        </div>
        {onRemove && <IconButton label={`Elimina il tema ${index + 1}`} onClick={onRemove} className="mb-1"><Trash2 className="h-4 w-4" /></IconButton>}
      </div>
      {sorted.map(({ p, i }) => (
        <PositionBlock key={p.id} position={p} topicIndex={index}
          onChange={(fn) => onChange((t) => fn(t.positions[i]))}
          onRemove={p.kind === "fallback" ? () => onChange((t) => { t.positions.splice(i, 1); }) : undefined} />
      ))}
      <Button variant="ghost" size="sm" className="justify-self-start"
        onClick={() => onChange((t) => { t.positions.push({ id: uid(), kind: "fallback", ideal_language: null, rules: [{ id: uid(), text: "" }] }); })}>
        <Plus className="h-4 w-4" aria-hidden /> Aggiungi posizione di ripiego
      </Button>
    </article>
  );
}

const HINT: Record<Position["kind"], string> = {
  starting: "Quello che firmereste volentieri.",
  fallback: "Il compromesso che accettereste se la partenza non regge.",
  not_acceptable: "La linea rossa: se il contratto contiene questo, va rinegoziato.",
};

function PositionBlock({ position, topicIndex, onChange, onRemove }: {
  position: Position; topicIndex: number; onChange: (fn: (p: Position) => void) => void; onRemove?: () => void;
}) {
  const tone = position.kind === "not_acceptable" ? "border-l-danger" : position.kind === "fallback" ? "border-l-warning" : "border-l-success";
  return (
    <fieldset className={`grid gap-3 border-l-2 ${tone} pl-4`}>
      <legend className="sr-only">{KIND_LABEL[position.kind]} del tema {topicIndex + 1}</legend>
      <div className="flex items-center gap-2">
        <div className="flex-1">
          <p className="text-sm font-medium">{KIND_LABEL[position.kind]}</p>
          <p className="text-xs text-text-muted">{HINT[position.kind]}</p>
        </div>
        {onRemove && <IconButton label="Elimina questa posizione di ripiego" onClick={onRemove}><Trash2 className="h-4 w-4" /></IconButton>}
      </div>
      {position.rules.map((r, ri) => (
        <div key={r.id} className="flex items-start gap-2">
          <label className="sr-only" htmlFor={r.id}>Regola {ri + 1}</label>
          <textarea id={r.id} rows={1} value={r.text} placeholder="Una condizione verificabile"
            onChange={(e) => onChange((p) => { p.rules[ri].text = e.target.value; })}
            className="min-h-10 flex-1 resize-y rounded-md border border-border-input bg-bg px-3 py-2 text-sm" />
          {position.rules.length > 1 && (
            <IconButton label={`Elimina la regola ${ri + 1}`} onClick={() => onChange((p) => { p.rules.splice(ri, 1); })}><Trash2 className="h-4 w-4" /></IconButton>
          )}
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        <Button variant="ghost" size="sm" onClick={() => onChange((p) => { p.rules.push({ id: uid(), text: "" }); })}>
          <Plus className="h-4 w-4" aria-hidden /> Aggiungi regola
        </Button>
        {position.kind !== "not_acceptable" && position.ideal_language === null && (
          <Button variant="ghost" size="sm" onClick={() => onChange((p) => { p.ideal_language = ""; })}>
            <Plus className="h-4 w-4" aria-hidden /> Testo ideale
          </Button>
        )}
      </div>
      {position.kind !== "not_acceptable" && position.ideal_language !== null && (
        <div className="grid gap-1">
          <label htmlFor={position.id + "-ideal"} className="text-xs font-medium">Testo ideale <span className="font-normal text-text-muted">(la formulazione approvata dallo studio)</span></label>
          <textarea id={position.id + "-ideal"} rows={2} value={position.ideal_language}
            onChange={(e) => onChange((p) => { p.ideal_language = e.target.value; })}
            className="rounded-md border border-border-input bg-bg px-3 py-2 font-serif text-sm" />
        </div>
      )}
    </fieldset>
  );
}
