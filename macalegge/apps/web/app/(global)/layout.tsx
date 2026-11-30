import { AppShell } from "@/components/app-shell";
import { listProjects } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function GlobalLayout({ children }: { children: React.ReactNode }) {
  const p = (await listProjects())[0];
  return <AppShell projectId={p?.id ?? null} projectName={p?.name ?? null}>{children}</AppShell>;
}
