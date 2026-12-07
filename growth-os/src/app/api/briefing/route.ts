import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { getUserOrNull } from "@/lib/supabase/server";
import { AI_NOT_CONFIGURED, FALLBACK, MODEL, aiErrorMessage, aiProvider, getAnthropic, isAiConfigured } from "@/lib/ai/client";
import { GeminiError, geminiParse } from "@/lib/ai/gemini";
import { BRIEFING_SYSTEM } from "@/lib/ai/prompts";
import { BriefingSchema } from "@/lib/ai/briefing";
import { portfolioSnapshot } from "@/lib/ai/context";
import { loadWorkspace } from "@/lib/workspace";
import { addDays } from "@/lib/metrics";
import { todayISO } from "@/lib/utils";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST() {
  const ctx = await getUserOrNull();
  if (!ctx) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAiConfigured()) return Response.json({ error: AI_NOT_CONFIGURED }, { status: 503 });
  const sb = ctx.supabase;
  const today = todayISO();

  try {
    const ws = await loadWorkspace(sb, today);
    const since = addDays(today, -14);
    const [comms, recs] = await Promise.all([
      sb.from("client_communications").select("client_id, comm_date, channel, comm_type, summary, follow_up_required, follow_up_done, follow_up_date").gte("comm_date", since).order("comm_date", { ascending: false }).limit(100),
      sb.from("ai_recommendations").select("client_id, priority, status, problem, recommended_action, created_at").in("status", ["proposed", "accepted"]).limit(100),
    ]);
    const names = new Map(ws.clients.map((c) => [c.id, c.client_name]));
    const data = {
      portfolio: portfolioSnapshot(ws),
      open_tasks: ws.tasks.map((t) => ({ title: t.title, client: t.client_id ? names.get(t.client_id) : null, priority: t.priority, due: t.due_date, status: t.status })),
      recent_journal: ws.decisions.filter((d) => d.decision_date >= since).map((d) => ({ client: names.get(d.client_id), date: d.decision_date, change: d.what_changed, why: d.why_changed, outcome: d.outcome, review_date: d.review_date })),
      recent_communications: (comms.data ?? []).map((c) => ({ ...c, client: names.get(c.client_id), client_id: undefined })),
      open_recommendations: (recs.data ?? []).map((r) => ({ ...r, client: names.get(r.client_id), client_id: undefined })),
    };

    const prompt = `Today is ${today}. Write today's briefing from this workspace data:\n\n${JSON.stringify(data)}`;
    let briefing;
    if (aiProvider() === "gemini") {
      briefing = await geminiParse({ system: BRIEFING_SYSTEM, text: prompt, schema: BriefingSchema, name: "daily_briefing" });
    } else {
      const res = await getAnthropic().beta.messages.parse({
        model: MODEL,
        max_tokens: 16000,
        system: BRIEFING_SYSTEM,
        output_config: { effort: "high", format: betaZodOutputFormat(BriefingSchema) },
        messages: [{ role: "user", content: prompt }],
        ...FALLBACK,
      });
      briefing = res.stop_reason === "refusal" ? null : res.parsed_output;
    }
    if (!briefing) {
      return Response.json({ error: "The briefing could not be generated. Try again." }, { status: 502 });
    }
    const { error } = await sb
      .from("daily_briefings")
      .upsert({ user_id: ctx.userId, briefing_date: today, content: briefing, created_at: new Date().toISOString() }, { onConflict: "user_id,briefing_date" });
    if (error) return Response.json({ error: error.message }, { status: 500 });
    return Response.json({ ok: true });
  } catch (e) {
    console.error("[briefing]", e);
    return Response.json({ error: aiErrorMessage(e) }, { status: e instanceof Anthropic.APIError || e instanceof GeminiError ? 502 : 500 });
  }
}
