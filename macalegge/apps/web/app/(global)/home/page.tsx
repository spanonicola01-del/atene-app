import { FolderOpen } from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { listDocuments, listProjects } from "@/lib/store";
import { NewProject } from "./new-project";

export const metadata = { title: "Home" };

export default async function Home() {
  const projects = await listProjects();
  const fileCount = new Map(await Promise.all(projects.map(async (p) => [p.id, (await listDocuments(p.id)).length] as const)));
  return (
    <div className="mx-auto grid max-w-page gap-6 px-4 py-8">
      <h1 className="text-xl">Pratiche</h1>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {projects.map((p) => (
          <li key={p.id}>
            <Link href={`/p/${p.id}/chat`} className="block">
              <Card className="grid gap-2 hover:bg-surface">
                <div className="flex items-center gap-2 font-medium"><FolderOpen className="h-5 w-5 text-text-muted" aria-hidden />{p.name}</div>
                <p className="text-sm text-text-muted">{p.practice_area ?? "Nessuna area"} · {fileCount.get(p.id) ?? 0} file</p>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
      {projects.length === 0 && <p className="text-sm text-text-muted">Non c'è ancora nessuna pratica: creane una per caricare documenti, chiedere e fare Review.</p>}
      <NewProject open={projects.length === 0} />
    </div>
  );
}
