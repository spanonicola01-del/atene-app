import { Plus, Scale } from "lucide-react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { listPlaybooks } from "@/lib/review-store";

export const metadata = { title: "Modelli" };
export const dynamic = "force-dynamic";

export default async function Templates() {
  const playbooks = await listPlaybooks();
  return (
    <div className="mx-auto grid max-w-page gap-6 px-4 py-8">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="min-w-0 flex-1 text-xl">Playbook</h1>
        <Link href="/templates/playbooks/new" className="inline-flex h-10 items-center gap-2 rounded-md bg-accent px-4 text-sm font-medium text-on-accent hover:bg-accent-hover">
          <Plus className="h-4 w-4" aria-hidden /> Nuovo playbook
        </Link>
      </div>
      {playbooks.length === 0 ? (
        <EmptyState icon={<Scale />} title="Nessun playbook">Un playbook raccoglie le posizioni dello studio su un tipo di contratto. Le Review lo usano come metro.</EmptyState>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {playbooks.map((p) => (
            <li key={p.id}>
              <Link href={`/templates/playbooks/${p.id}`} className="block">
                <Card className="grid gap-1 hover:bg-surface">
                  <p className="font-medium">{p.name}</p>
                  <p className="text-sm text-text-muted">{p.practice_area ?? "Nessuna area"} · {p.topics.length} {p.topics.length === 1 ? "tema" : "temi"}</p>
                </Card>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <p className="text-sm text-text-muted">Modelli di stesura e temi dello studio arrivano con la tappa 2c.</p>
    </div>
  );
}
