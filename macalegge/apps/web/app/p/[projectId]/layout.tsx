import { notFound } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { getProject } from "@/lib/store";

export const dynamic = "force-dynamic";

export default async function ProjectLayout({ children, params }: { children: React.ReactNode; params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const project = await getProject(projectId);
  if (!project) notFound();
  return <AppShell projectId={project.id} projectName={project.name}>{children}</AppShell>;
}
