// Esci: da questo dispositivo, oppure da tutti (scope=global, per esempio dopo aver perso il telefono).
import { NextResponse, type NextRequest } from "next/server";
import { authEnabled } from "@/lib/auth/config";
import { supabaseServer } from "@/lib/auth/server";

export async function POST(request: NextRequest) {
  if (authEnabled()) {
    const form = await request.formData().catch(() => null);
    const scope = form?.get("scope") === "global" ? "global" : "local";
    await (await supabaseServer()).auth.signOut({ scope });
  }
  return NextResponse.redirect(new URL("/login?uscito=1", request.nextUrl.origin), { status: 303 });
}
