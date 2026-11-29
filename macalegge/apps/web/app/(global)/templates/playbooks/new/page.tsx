import { PlaybookEditor } from "@/components/playbook-editor";
import { safeBack } from "@/lib/safe-back";

export const metadata = { title: "Nuovo playbook" };

export default async function NewPlaybook({ searchParams }: { searchParams: Promise<{ back?: string }> }) {
  return <PlaybookEditor backHref={safeBack((await searchParams).back)} />;
}
