import { notFound } from "next/navigation";
import { ChatView } from "@/components/chat-view";
import { chatSources } from "@/lib/chat-sources";
import { getChat, listDocuments, listMessages } from "@/lib/store";

export default async function ChatPage({ params }: { params: Promise<{ projectId: string; chatId: string }> }) {
  const { projectId, chatId } = await params;
  const chat = await getChat(chatId);
  if (!chat || chat.project_id !== projectId) notFound();
  const ready = (await listDocuments(projectId)).filter((d) => d.status === "ready").length;
  return <ChatView key={chatId} projectId={projectId} chatId={chatId} initial={await listMessages(chatId)} readyDocs={ready} sources={await chatSources(ready)} />;
}
