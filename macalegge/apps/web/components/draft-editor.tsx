"use client";
import * as Dialog from "@radix-ui/react-dialog";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { ArrowLeft, Download, Lock, PanelRight, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { DraftVersion } from "@/lib/draft-store";
import { EditorPanel } from "./editor-panel";
import { EditorToolbar } from "./editor-toolbar";
import { Badge } from "./ui/badge";
import { Button, IconButton } from "./ui/button";

type SaveState = "saved" | "saving" | "dirty" | "error";
const AUTOSAVE_MS = 30_000;
const LOCK_RENEW_MS = 60_000;

/** Un id per scheda: due schede aperte sulla stessa bozza si comportano come due persone. */
function useSession() {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    let s: string | null = null;
    try { s = sessionStorage.getItem("macalegge:session"); } catch {}
    if (!s) { s = crypto.randomUUID(); try { sessionStorage.setItem("macalegge:session", s); } catch {} }
    setId(s);
  }, []);
  return id;
}

const words = (t: string) => (t.trim() ? t.trim().split(/\s+/).length : 0);

export function DraftEditor({ projectId, draftId, name, html, current: initialCurrent, published: initialPublished, versions: initialVersions, aiEnabled }: {
  projectId: string; draftId: string; name: string; html: string; current: number; published: number | null; versions: DraftVersion[]; aiEnabled: boolean;
}) {
  const session = useSession();
  const [lock, setLock] = useState<"pending" | "mine" | "other">("pending");
  const [state, setState] = useState<SaveState>("saved");
  const [notice, setNotice] = useState<{ tone: "danger" | "warning" | "success"; text: string } | null>(null);
  const [current, setCurrent] = useState(initialCurrent);
  const [published, setPublished] = useState(initialPublished);
  const [versions, setVersions] = useState(initialVersions);
  const [preview, setPreview] = useState<DraftVersion | null>(null);
  const [title, setTitle] = useState(name);
  const [editingTitle, setEditingTitle] = useState(false);
  const [panel, setPanel] = useState(false);
  // il pannello parte aperto solo dove c'è spazio accanto alla pagina
  useEffect(() => { if (window.matchMedia("(min-width: 1024px)").matches) setPanel(true); }, []);
  const [count, setCount] = useState({ all: 0, sel: 0 });
  const base = useRef(initialCurrent);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // onUpdate viene registrato una volta sola: passa da qui per usare sempre la versione aggiornata di save
  const saveRef = useRef<(label: "manual" | "autosave") => Promise<boolean>>(async () => false);

  const editor = useEditor({
    extensions: [StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: false, code: false, codeBlock: false, horizontalRule: false })],
    content: html,
    editable: false,
    immediatelyRender: false,
    editorProps: { attributes: { class: "doc-content", "aria-label": "Testo della bozza", role: "textbox", "aria-multiline": "true" } },
    onUpdate: ({ editor: e }) => {
      setState("dirty");
      setCount((c) => ({ ...c, all: words(e.getText()) }));
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void saveRef.current("autosave"), AUTOSAVE_MS);
    },
    onSelectionUpdate: ({ editor: e }) => {
      const { from, to } = e.state.selection;
      setCount((c) => ({ ...c, sel: from === to ? 0 : words(e.state.doc.textBetween(from, to, " ")) }));
    },
    onCreate: ({ editor: e }) => setCount({ all: words(e.getText()), sel: 0 }),
  });

  const refresh = useCallback(async () => {
    const r = await fetch(`/api/drafts/${draftId}`);
    if (r.ok) { const d = await r.json(); setVersions(d.versions); setPublished(d.published_version); }
  }, [draftId]);

  // blocco: uno alla volta; si rinnova finché l'editor è aperto, si libera all'uscita
  useEffect(() => {
    if (!session) return;
    const take = async () => {
      const r = await fetch(`/api/drafts/${draftId}/lock`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ session }) });
      setLock(r.ok ? "mine" : "other");
    };
    void take();
    const t = setInterval(take, LOCK_RENEW_MS);
    const release = () => fetch(`/api/drafts/${draftId}/lock`, { method: "DELETE", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ session }) });
    window.addEventListener("pagehide", release);
    return () => { clearInterval(t); window.removeEventListener("pagehide", release); void release(); };
  }, [draftId, session]);

  useEffect(() => { editor?.setEditable(lock === "mine"); }, [editor, lock]);

  useEffect(() => {
    if (state !== "dirty") return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [state]);

  const save = useCallback(async (label: "manual" | "autosave") => {
    if (!editor || !session || lock !== "mine") return false;
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    setState("saving");
    const r = await fetch(`/api/drafts/${draftId}`, {
      method: "PUT", headers: { "content-type": "application/json" },
      body: JSON.stringify({ session, html: editor.getHTML(), baseVersion: base.current, label }),
    });
    if (r.ok) {
      const d = await r.json();
      base.current = d.current;
      setCurrent(d.current);
      if (d.name) setTitle(d.name);
      setState("saved");
      void refresh();
      return true;
    }
    const err = await r.json().catch(() => ({}));
    setState("error");
    if (r.status === 409) setNotice({ tone: "warning", text: "La bozza è cambiata dopo che l'hai aperta. Copia le tue modifiche e ricarica la pagina." });
    else if (r.status === 423) { setLock("other"); setNotice({ tone: "warning", text: "Un collega ha preso la bozza: le tue ultime modifiche non sono salvate." }); }
    else setNotice({ tone: "danger", text: err.error ?? "Salvataggio non riuscito. Riprova." });
    return false;
  }, [editor, session, lock, draftId, refresh]);

  useEffect(() => { saveRef.current = save; }, [save]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") { e.preventDefault(); void save("manual"); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save]);

  async function publish() {
    if (state === "dirty" && !(await save("manual"))) return;
    const r = await fetch(`/api/drafts/${draftId}/publish`, { method: "POST" });
    if (r.ok) { setPublished((await r.json()).published_version); setNotice({ tone: "success", text: "Pubblicata: chat e ricerca ora leggono questa versione." }); void refresh(); }
  }

  async function restore(number: number) {
    if (!session) return;
    if (state === "dirty" && !(await save("manual"))) return;
    const r = await fetch(`/api/drafts/${draftId}/restore`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ session, number }) });
    if (!r.ok) return setNotice({ tone: "danger", text: (await r.json().catch(() => ({}))).error ?? "Ripristino non riuscito." });
    const d = await r.json();
    base.current = d.current;
    setCurrent(d.current);
    editor?.commands.setContent(d.html, { emitUpdate: false });
    setState("saved");
    setPreview(null);
    setNotice({ tone: "success", text: `Ripristinata la versione ${number}. La versione precedente resta nella cronologia.` });
    void refresh();
  }

  async function rename() {
    setEditingTitle(false);
    const t = title.trim();
    if (!t) return setTitle(name);
    const r = await fetch(`/api/drafts/${draftId}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: t }) });
    if (!r.ok) setNotice({ tone: "danger", text: "Il nome non è stato salvato." });
  }

  /** Riscrive con l'AI solo il passaggio selezionato; la modifica è una normale transazione dell'editor (Ctrl+Z annulla). */
  async function askAi(instruction: string): Promise<string | null> {
    if (!editor || !session) return "Editor non pronto.";
    const { from, to } = editor.state.selection;
    if (from === to) return "Seleziona prima il passaggio da modificare.";
    const selection = editor.state.doc.textBetween(from, to, "\n");
    const r = await fetch(`/api/drafts/${draftId}/ai-edit`, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ session, selection, instruction, documentText: editor.getText() }),
    });
    const out = await r.json().catch(() => ({}));
    if (!r.ok) return out.error ?? "Modifica non riuscita.";
    editor.chain().focus().insertContentAt({ from, to }, out.replacement).run();
    setNotice({ tone: "success", text: `Passaggio modificato dall'AI: ${out.note} (Ctrl+Z per annullare).` });
    return null;
  }

  async function pin(number: number, pinned: boolean) {
    await fetch(`/api/drafts/${draftId}/pin`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ number, pinned }) });
    void refresh();
  }

  const status = { saved: "Salvato", saving: "Salvataggio…", dirty: "Modifiche non salvate", error: "Non salvato" }[state];
  const pubTag = published === null ? "Non pubblicata" : published === current && state !== "dirty" ? "Pubblicata" : "Modifiche non pubblicate";

  return (
    <div className="flex h-full flex-col">
      <header className="flex min-h-header flex-wrap items-center gap-2 border-b border-border bg-bg px-3 py-2">
        <Link href={`/p/${projectId}/drafting`} className="inline-flex items-center gap-1 text-sm text-text-muted hover:text-text">
          <ArrowLeft className="h-4 w-4" aria-hidden /> Stesura
        </Link>
        <div className="min-w-0 flex-1">
          {editingTitle ? (
            <form onSubmit={(e) => { e.preventDefault(); void rename(); }}>
              <label htmlFor="draft-title" className="sr-only">Nome della bozza</label>
              <input id="draft-title" autoFocus value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} onBlur={() => void rename()}
                onKeyDown={(e) => { if (e.key === "Escape") { setTitle(name); setEditingTitle(false); } }}
                className="h-8 w-full rounded-md border border-border-input bg-bg px-2 text-sm" />
            </form>
          ) : (
            <h1 className="truncate text-sm font-medium">
              <button type="button" onClick={() => setEditingTitle(true)} title="Rinomina" className="max-w-full truncate rounded px-1 hover:bg-surface-2">{title}</button>
            </h1>
          )}
        </div>
        <Badge tone={pubTag === "Pubblicata" ? "success" : "warning"}>{pubTag}</Badge>
        <span role="status" className={state === "error" ? "text-sm text-danger" : "text-sm text-text-muted"}>{status}</span>
        <Button size="sm" variant="secondary" onClick={() => save("manual")} disabled={lock !== "mine" || state === "saving"} title="Salva (Ctrl+S)">Salva</Button>
        <Button size="sm" onClick={publish} disabled={lock !== "mine"}>Pubblica</Button>
        <a href={`/api/drafts/${draftId}/docx`} className="inline-flex h-8 items-center gap-1 rounded-md px-3 text-sm hover:bg-surface-2">
          <Download className="h-4 w-4" aria-hidden /> .docx
        </a>
        <IconButton label={panel ? "Chiudi il pannello" : "Apri il pannello"} aria-expanded={panel} onClick={() => setPanel(!panel)}><PanelRight className="h-4 w-4" /></IconButton>
      </header>
      {lock === "other" && (
        <p role="alert" className="flex items-center gap-2 border-b border-warning bg-warning-soft px-4 py-2 text-sm text-warning">
          <Lock className="h-4 w-4" aria-hidden /> Un collega (o un&apos;altra scheda) sta modificando questa bozza: puoi leggerla, non modificarla.
        </p>
      )}
      {notice && (
        <p role="alert" className={`flex items-center gap-2 border-b px-4 py-2 text-sm ${notice.tone === "danger" ? "border-danger bg-danger-soft text-danger" : notice.tone === "warning" ? "border-warning bg-warning-soft text-warning" : "border-success bg-success-soft text-success"}`}>
          <span className="flex-1">{notice.text}</span>
          <IconButton label="Chiudi l'avviso" onClick={() => setNotice(null)}><X className="h-4 w-4" /></IconButton>
        </p>
      )}
      <EditorToolbar editor={editor} disabled={lock !== "mine"} />
      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1 overflow-y-auto bg-surface px-4 py-6">
          <div className="mx-auto min-h-[1123px] w-full max-w-[794px] rounded-sm bg-bg px-6 py-10 shadow-card sm:px-16 sm:py-16">
            <EditorContent editor={editor} />
          </div>
        </div>
        {panel && (
          <aside aria-label="Cronologia e chat" className="fixed inset-0 z-30 w-full border-l border-border bg-surface pt-header lg:static lg:z-auto lg:w-panel lg:shrink-0 lg:pt-0">
            <div className="absolute right-2 top-2 lg:hidden"><IconButton label="Chiudi il pannello" onClick={() => setPanel(false)}><X className="h-4 w-4" /></IconButton></div>
            <EditorPanel draftId={draftId} versions={versions} current={current} published={published} readOnly={lock !== "mine"}
              selectionWords={count.sel} onRestore={restore} onPin={pin} onPreview={setPreview} aiEnabled={aiEnabled} onAsk={askAi} />
          </aside>
        )}
      </div>
      <footer className="flex h-8 items-center gap-4 border-t border-border bg-bg px-4 text-xs text-text-muted">
        <span>{count.sel ? `${count.sel} di ${count.all} parole` : `${count.all} parole`}</span>
        <span>Versione {current}</span>
      </footer>

      <Dialog.Root open={!!preview} onOpenChange={(o) => !o && setPreview(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-overlay opacity-50" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-50 grid max-h-[85dvh] w-[calc(100vw-32px)] max-w-[840px] -translate-x-1/2 -translate-y-1/2 grid-rows-[auto_1fr_auto] gap-4 rounded-lg bg-bg p-6 shadow-sheet">
            <Dialog.Title className="text-lg">Versione {preview?.number}</Dialog.Title>
            {/* HTML ripulito dal server: solo elementi di testo, nessun attributo */}
            <div className="doc-content overflow-y-auto rounded-md border border-border p-6" dangerouslySetInnerHTML={{ __html: preview?.html ?? "" }} />
            <div className="flex justify-end gap-2">
              <Dialog.Close asChild><Button variant="secondary">Chiudi</Button></Dialog.Close>
              {preview && preview.number !== current && <Button disabled={lock !== "mine"} onClick={() => restore(preview.number)}>Ripristina questa versione</Button>}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
