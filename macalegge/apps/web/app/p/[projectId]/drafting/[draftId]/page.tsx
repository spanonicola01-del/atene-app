import { notFound } from "next/navigation";
import { DraftEditor } from "@/components/draft-editor";
import { currentHtml, getDraft } from "@/lib/draft-store";
import { aiEnabled } from "@/lib/ai/claude";

export const metadata = { title: "Bozza" };
export const dynamic = "force-dynamic";

export default async function DraftPage({ params }: { params: Promise<{ projectId: string; draftId: string }> }) {
  const { projectId, draftId } = await params;
  const d = getDraft(draftId);
  if (!d || d.project_id !== projectId) notFound();
  return (
    <DraftEditor key={d.id} projectId={projectId} draftId={d.id} name={d.name} html={currentHtml(d)}
      current={d.current} published={d.published_version} versions={d.versions} aiEnabled={aiEnabled()} />
  );
}
