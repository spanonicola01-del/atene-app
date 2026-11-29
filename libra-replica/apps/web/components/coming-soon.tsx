import type { ReactNode } from "react";
import { EmptyState } from "./ui/empty-state";

/** Schermata non ancora costruita: dice cosa arriverà, senza fingere di funzionare. */
export function ComingSoon({ icon, title, what, milestone }: { icon: ReactNode; title: string; what: string; milestone: string }) {
  return (
    <EmptyState icon={icon} title={title}>
      <p>{what}</p>
      <p className="mt-2 text-xs">In costruzione · {milestone}</p>
    </EmptyState>
  );
}
