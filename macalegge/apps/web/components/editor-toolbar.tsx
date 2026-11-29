"use client";
import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import { Bold, Heading1, Heading2, Heading3, Italic, List, ListOrdered, Pilcrow, Quote, Redo2, Strikethrough, Underline, Undo2 } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./ui/cn";

function Tool({ label, shortcut, active, disabled, onClick, children }: {
  label: string; shortcut?: string; active?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode;
}) {
  return (
    <button type="button" aria-label={label} title={shortcut ? `${label} (${shortcut})` : label}
      aria-pressed={active === undefined ? undefined : active} disabled={disabled}
      onMouseDown={(e) => e.preventDefault()} /* non togliere la selezione dal testo */
      onClick={onClick}
      className={cn("grid h-8 w-8 place-items-center rounded-md text-text hover:bg-surface-2 disabled:opacity-40",
        active && "bg-accent-soft text-accent hover:bg-accent-soft")}>
      {children}
    </button>
  );
}

const Sep = () => <span className="mx-1 h-5 w-px bg-border" aria-hidden />;

export function EditorToolbar({ editor, disabled }: { editor: Editor | null; disabled: boolean }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => e ? {
      bold: e.isActive("bold"), italic: e.isActive("italic"), underline: e.isActive("underline"), strike: e.isActive("strike"),
      h1: e.isActive("heading", { level: 1 }), h2: e.isActive("heading", { level: 2 }), h3: e.isActive("heading", { level: 3 }),
      p: e.isActive("paragraph"), ul: e.isActive("bulletList"), ol: e.isActive("orderedList"), quote: e.isActive("blockquote"),
      undo: e.can().undo(), redo: e.can().redo(),
    } : null,
  });
  if (!editor || !s) return null;
  const c = () => editor.chain().focus();
  const off = disabled;
  return (
    <div role="toolbar" aria-label="Formattazione" className="flex flex-wrap items-center gap-0.5 border-b border-border bg-bg px-3 py-1">
      <Tool label="Annulla" shortcut="Ctrl+Z" disabled={off || !s.undo} onClick={() => c().undo().run()}><Undo2 className="h-4 w-4" /></Tool>
      <Tool label="Ripeti" shortcut="Ctrl+Shift+Z" disabled={off || !s.redo} onClick={() => c().redo().run()}><Redo2 className="h-4 w-4" /></Tool>
      <Sep />
      <Tool label="Grassetto" shortcut="Ctrl+B" active={s.bold} disabled={off} onClick={() => c().toggleBold().run()}><Bold className="h-4 w-4" /></Tool>
      <Tool label="Corsivo" shortcut="Ctrl+I" active={s.italic} disabled={off} onClick={() => c().toggleItalic().run()}><Italic className="h-4 w-4" /></Tool>
      <Tool label="Sottolineato" shortcut="Ctrl+U" active={s.underline} disabled={off} onClick={() => c().toggleUnderline().run()}><Underline className="h-4 w-4" /></Tool>
      <Tool label="Barrato" active={s.strike} disabled={off} onClick={() => c().toggleStrike().run()}><Strikethrough className="h-4 w-4" /></Tool>
      <Sep />
      <Tool label="Testo normale" active={s.p} disabled={off} onClick={() => c().setParagraph().run()}><Pilcrow className="h-4 w-4" /></Tool>
      <Tool label="Titolo 1" active={s.h1} disabled={off} onClick={() => c().toggleHeading({ level: 1 }).run()}><Heading1 className="h-4 w-4" /></Tool>
      <Tool label="Titolo 2" active={s.h2} disabled={off} onClick={() => c().toggleHeading({ level: 2 }).run()}><Heading2 className="h-4 w-4" /></Tool>
      <Tool label="Titolo 3" active={s.h3} disabled={off} onClick={() => c().toggleHeading({ level: 3 }).run()}><Heading3 className="h-4 w-4" /></Tool>
      <Sep />
      <Tool label="Elenco puntato" active={s.ul} disabled={off} onClick={() => c().toggleBulletList().run()}><List className="h-4 w-4" /></Tool>
      <Tool label="Elenco numerato" active={s.ol} disabled={off} onClick={() => c().toggleOrderedList().run()}><ListOrdered className="h-4 w-4" /></Tool>
      <Tool label="Citazione" active={s.quote} disabled={off} onClick={() => c().toggleBlockquote().run()}><Quote className="h-4 w-4" /></Tool>
    </div>
  );
}
