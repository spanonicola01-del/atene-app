import type { ReactNode } from "react";

export function EmptyState({ icon, title, children, action }: { icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mx-auto grid max-w-chat justify-items-center gap-3 px-4 py-10 text-center">
      <div className="text-text-muted [&>svg]:h-8 [&>svg]:w-8" aria-hidden>{icon}</div>
      <h2 className="text-lg">{title}</h2>
      {children && <div className="text-sm text-text-muted">{children}</div>}
      {action}
    </div>
  );
}
