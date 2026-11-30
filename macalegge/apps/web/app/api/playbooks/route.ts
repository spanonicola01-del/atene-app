import { NextResponse } from "next/server";
import { PlaybookInput } from "@/lib/review-types";
import { createPlaybook, listPlaybooks } from "@/lib/review-store";

export async function GET() {
  return NextResponse.json(await listPlaybooks());
}

export async function POST(req: Request) {
  const body = PlaybookInput.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Playbook non valido", issues: body.error.issues }, { status: 400 });
  return NextResponse.json(await createPlaybook(body.data), { status: 201 });
}
