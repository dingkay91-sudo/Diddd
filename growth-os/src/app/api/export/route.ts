import { NextResponse } from "next/server";
import { getUserOrNull } from "@/lib/supabase/server";

const TABLES = [
  "clients", "client_objectives", "campaigns", "performance_logs", "tasks", "optimization_decisions",
  "ai_recommendations", "client_communications", "reports", "chat_conversations", "chat_messages", "ai_proposals",
] as const;

/** Full JSON backup of the signed-in user's records (RLS limits every query to their own rows). */
export async function GET() {
  const auth = await getUserOrNull();
  if (!auth) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const out: Record<string, unknown> = { exported_at: new Date().toISOString(), account: auth.email };
  for (const t of TABLES) {
    const { data, error } = await auth.supabase.from(t).select("*").order("created_at", { ascending: true });
    if (error) return NextResponse.json({ error: `Export failed on ${t}: ${error.message}` }, { status: 500 });
    out[t] = data;
  }
  return new NextResponse(JSON.stringify(out, null, 2), {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="didi-growth-os-export-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
