"use client";
import * as Dialog from "@radix-ui/react-dialog";
import { Menu, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Sidebar } from "./sidebar";
import { IconButton } from "./ui/button";

/** Sidebar fissa da 1024 px in su; sotto, cassetto aperto dal pulsante menu. */
export function AppShell({ projectId, projectName, children }: { projectId: string | null; projectName: string | null; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  useEffect(() => setOpen(false), [path]);
  return (
    <div className="flex h-full">
      <div className="hidden lg:block"><Sidebar projectId={projectId} projectName={projectName} /></div>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-header shrink-0 items-center gap-2 border-b border-border px-3 lg:hidden">
          <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Trigger asChild><IconButton label="Apri il menu"><Menu className="h-5 w-5" /></IconButton></Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-40 bg-overlay opacity-50" />
              <Dialog.Content className="fixed inset-y-0 left-0 z-50 shadow-sheet" aria-describedby={undefined}>
                <Dialog.Title className="sr-only">Menu</Dialog.Title>
                <Sidebar projectId={projectId} projectName={projectName} />
                <Dialog.Close asChild><IconButton label="Chiudi il menu" className="absolute right-2 top-3"><X className="h-4 w-4" /></IconButton></Dialog.Close>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
          <span className="truncate text-sm font-medium">{projectName ?? "Macalegge"}</span>
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
      </div>
    </div>
  );
}
