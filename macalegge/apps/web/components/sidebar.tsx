"use client";
import { FileStack, FolderOpen, Home, LayoutTemplate, MessageSquare, Newspaper, PenLine, Scale, Search, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "./ui/cn";

type Item = { href: string; label: string; Icon: typeof Home };

function NavLink({ href, label, Icon, active }: Item & { active: boolean }) {
  return (
    <Link href={href} aria-current={active ? "page" : undefined}
      className={cn("relative flex h-10 items-center gap-3 rounded-md px-3 text-sm",
        active ? "bg-surface-2 font-medium text-text before:absolute before:left-0 before:top-2 before:h-6 before:w-0.5 before:rounded-pill before:bg-accent"
               : "text-text-muted hover:bg-surface-2 hover:text-text")}>
      <Icon className="h-5 w-5 shrink-0" aria-hidden />
      {label}
    </Link>
  );
}

/** projectId null: nessuna pratica ancora (studio appena creato): solo le voci generali. */
export function Sidebar({ projectId, projectName }: { projectId: string | null; projectName: string | null }) {
  const path = usePathname();
  const global: Item[] = [
    { href: "/search", label: "Cerca", Icon: Search },
    { href: "/home", label: "Home", Icon: Home },
    { href: "/novita", label: "Novità", Icon: Newspaper },
    { href: "/templates", label: "Modelli", Icon: LayoutTemplate },
  ];
  const project: Item[] = !projectId ? [] : [
    { href: `/p/${projectId}/chat`, label: "Chat", Icon: MessageSquare },
    { href: `/p/${projectId}/review`, label: "Review", Icon: Scale },
    { href: `/p/${projectId}/drafting`, label: "Stesura", Icon: PenLine },
    { href: `/p/${projectId}/files`, label: "File di progetto", Icon: FileStack },
  ];
  const isActive = (href: string) => path === href || path.startsWith(href + "/");
  return (
    <nav aria-label="Navigazione principale" className="flex h-full w-sidebar shrink-0 flex-col gap-1 border-r border-border bg-surface p-3">
      <div className="mb-3 flex h-10 items-center px-3 text-lg font-semibold">Macalegge</div>
      {global.map((i) => <NavLink key={i.href} {...i} active={isActive(i.href)} />)}
      <hr className="my-3 border-border" />
      <Link href="/home" className="mb-1 flex h-10 items-center gap-2 rounded-md px-3 text-sm font-medium hover:bg-surface-2" title="Cambia progetto">
        <FolderOpen className="h-5 w-5 shrink-0 text-text-muted" aria-hidden />
        <span className="truncate">{projectName ?? "Nessuna pratica: creane una"}</span>
      </Link>
      {project.map((i) => <NavLink key={i.href} {...i} active={isActive(i.href)} />)}
      <div className="mt-auto">
        <NavLink href="/settings" label="Impostazioni" Icon={Settings} active={isActive("/settings")} />
      </div>
    </nav>
  );
}
