import { notFound } from "next/navigation";
import { PlaybookEditor } from "@/components/playbook-editor";
import { getPlaybook } from "@/lib/review-store";
import { safeBack } from "@/lib/safe-back";

export const metadata = { title: "Playbook" };
export const dynamic = "force-dynamic";

export default async function EditPlaybook({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ back?: string }>;
}) {
  const pb = await getPlaybook((await params).id);
  if (!pb) notFound();
  const { id, created_at, updated_at, ...input } = pb;
  void created_at;
  return <PlaybookEditor key={id} id={id} initial={input} updatedAt={updated_at} backHref={safeBack((await searchParams).back)} />;
}
