import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { getUserOrNull } from "@/lib/supabase/server";
import { AI_NOT_CONFIGURED, FALLBACK, MODEL, aiErrorMessage, aiProvider, getAnthropic, isAiConfigured } from "@/lib/ai/client";
import { GeminiError, geminiParse } from "@/lib/ai/gemini";
import { REPORT_SYSTEM } from "@/lib/ai/prompts";
import { summarizeMetrics } from "@/lib/ai/context";
import { getClientBundle } from "@/lib/data";
import { aggregateLogs, logsInRange } from "@/lib/metrics";
import { evaluateObjective } from "@/lib/objectives";
import { keyMetricsMarkdown, previousPeriod } from "@/lib/reports";
import { formatDate, todayISO } from "@/lib/utils";

export const runtime = "nodejs";
export const maxDuration = 300;

const D = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const Body = z
  .object({ clientId: z.uuid(), report_type: z.enum(["weekly", "monthly", "custom"]), period_start: D, period_end: D })
  .refine((b) => b.period_end >= b.period_start, "End must be after start");

const Sections = z.object({
  objective: z.string(),
  work_completed: z.string(),
  campaign_performance: z.string(),
  tests_conducted: z.string(),
  findings: z.string(),
  challenges: z.string(),
  optimization_actions: z.string(),
  next_plan: z.string(),
});

export async function POST(req: Request) {
  const ctx = await getUserOrNull();
  if (!ctx) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!isAiConfigured()) return Response.json({ error: AI_NOT_CONFIGURED }, { status: 503 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: z.prettifyError(parsed.error) }, { status: 400 });
  const { clientId, report_type, period_start: from, period_end: to } = parsed.data;
  const sb = ctx.supabase;
  const today = todayISO();

  try {
    const b = await getClientBundle(sb, clientId);
    const c = b.client;
    const inPeriod = (d: string | null | undefined) => !!d && d.slice(0, 10) >= from && d.slice(0, 10) <= to;
    const prev = previousPeriod(from, to);
    const periodLogs = logsInRange(b.logs, { from, to });
    const keyMetrics = keyMetricsMarkdown(b.logs, b.campaigns, from, to, c.currency);

    const data = {
      reporting_period: { from, to, type: report_type, previous_period: prev },
      client: {
        name: c.client_name, business: c.business_name, industry: c.industry, currency: c.currency,
        product_service: c.product_service, offer: c.offer_description, primary_objective: c.primary_objective,
        secondary_objectives: c.secondary_objectives, target_kpis: c.target_kpis, challenges: c.current_challenges,
      },
      objectives: b.objectives.map((o) => ({ title: o.title, progress_now: evaluateObjective(o, b.logs, today) })),
      campaigns: b.campaigns.map((k) => {
        const cur = periodLogs.filter((l) => l.campaign_id === k.id);
        const before = logsInRange(b.logs, prev).filter((l) => l.campaign_id === k.id);
        return {
          name: k.name, platform: k.platform, status: k.status, objective: k.objective, optimization_goal: k.optimization_goal,
          this_period: cur.length ? { logs: cur.length, days_covered: new Set(cur.map((l) => l.period_start)).size, metrics: summarizeMetrics(aggregateLogs(cur)) } : "no data logged",
          previous_period: before.length ? summarizeMetrics(aggregateLogs(before)) : "no data logged",
          creatives_this_period: [...new Set(cur.map((l) => l.creative_label).filter(Boolean))],
        };
      }),
      recorded_changes_and_tests: b.decisions.filter((d) => inPeriod(d.decision_date)),
      results_recorded_for_earlier_changes: b.decisions.filter((d) => !inPeriod(d.decision_date) && d.actual_result && inPeriod(d.review_date)),
      completed_tasks: b.tasks.filter((t) => t.status === "completed" && inPeriod(t.completed_at)).map((t) => ({ title: t.title, category: t.category, completed: t.completed_at?.slice(0, 10) })),
      implemented_recommendations: b.recommendations.filter((r) => r.status === "implemented" && inPeriod(r.implemented_at)),
      pending_recommendations: b.recommendations.filter((r) => r.status === "proposed" || r.status === "accepted").map((r) => ({ problem: r.problem, action: r.recommended_action, priority: r.priority })),
      open_tasks: b.tasks.filter((t) => t.status !== "completed").map((t) => ({ title: t.title, due: t.due_date, priority: t.priority })),
      communications: b.comms.filter((m) => inPeriod(m.comm_date)).map((m) => ({ date: m.comm_date, type: m.comm_type, summary: m.summary })),
    };

    const prompt = `Write the ${report_type} report sections for ${c.client_name}, period ${from} to ${to}. A key-metrics table is generated separately from the logs and inserted automatically — refer to its numbers but do not re-tabulate everything. Here it is for reference:\n\n${keyMetrics}\n\nWorkspace data:\n${JSON.stringify(data)}`;
    let sections;
    if (aiProvider() === "gemini") {
      sections = await geminiParse({ system: REPORT_SYSTEM, text: prompt, schema: Sections, name: "report_sections" });
    } else {
      const res = await getAnthropic().beta.messages.parse({
        model: MODEL,
        max_tokens: 16000,
        system: REPORT_SYSTEM,
        output_config: { effort: "high", format: betaZodOutputFormat(Sections) },
        messages: [{ role: "user", content: prompt }],
        ...FALLBACK,
      });
      sections = res.stop_reason === "refusal" ? null : res.parsed_output;
    }
    if (!sections) return Response.json({ error: "Report could not be generated. Try again." }, { status: 502 });

    const typeLabel = report_type === "weekly" ? "Weekly report" : report_type === "monthly" ? "Monthly report" : "Performance report";
    const { data: row, error } = await sb
      .from("reports")
      .insert({
        client_id: clientId,
        report_type,
        period_start: from,
        period_end: to,
        title: `${typeLabel} · ${c.client_name} · ${formatDate(from, { day: "numeric", month: "short" })} – ${formatDate(to)}`,
        sections: { ...sections, key_metrics: keyMetrics },
        generated_by_ai: true,
      })
      .select("id")
      .single();
    if (error) return Response.json({ error: error.message }, { status: 500 });
    return Response.json({ id: row.id });
  } catch (e) {
    console.error("[report]", e);
    return Response.json({ error: aiErrorMessage(e) }, { status: e instanceof Anthropic.APIError || e instanceof GeminiError ? 502 : 500 });
  }
}
