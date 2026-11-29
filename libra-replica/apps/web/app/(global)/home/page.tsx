import { FolderOpen } from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { listDocuments, listProjects } from "@/lib/store";

export const metadata = { title: "Home" };

export default function Home() {
  const projects = listProjects();
  return (
    <div className="mx-auto grid max-w-page gap-6 px-4 py-8">
      <h1 className="text-xl">Pratiche</h1>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {projects.map((p) => (
          <li key={p.id}>
            <Link href={`/p/${p.id}/chat`} className="block">
              <Card className="grid gap-2 hover:bg-surface">
                <div className="flex items-center gap-2 font-medium"><FolderOpen className="h-5 w-5 text-text-muted" aria-hidden />{p.name}</div>
                <p className="text-sm text-text-muted">{p.practice_area ?? "Nessuna area"} · {listDocuments(p.id).length} file</p>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
      <p className="text-sm text-text-muted">Creare, archiviare e condividere pratiche arriva con la tappa 2d.</p>
    </div>
  );
}
