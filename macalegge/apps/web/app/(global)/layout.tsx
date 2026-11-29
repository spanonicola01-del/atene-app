import { AppShell } from "@/components/app-shell";
import { listProjects } from "@/lib/store";

export const dynamic = "force-dynamic";

export default function GlobalLayout({ children }: { children: React.ReactNode }) {
  const p = listProjects()[0];
  return <AppShell projectId={p.id} projectName={p.name}>{children}</AppShell>;
}
