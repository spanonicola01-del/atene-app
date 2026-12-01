import { ChatView } from "@/components/chat-view";
import { chatSources } from "@/lib/chat-sources";
import { listDocuments } from "@/lib/store";

export const metadata = { title: "Chat" };

export default async function NewChat({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  const ready = (await listDocuments(projectId)).filter((d) => d.status === "ready").length;
  return <ChatView projectId={projectId} chatId={null} initial={[]} readyDocs={ready} sources={await chatSources(ready)} />;
}
