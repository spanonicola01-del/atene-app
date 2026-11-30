import { NextResponse } from "next/server";
import { getRun } from "@/lib/review-store";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const run = await getRun((await params).id);
  return run ? NextResponse.json(run) : NextResponse.json({ error: "Review non trovata" }, { status: 404 });
}
