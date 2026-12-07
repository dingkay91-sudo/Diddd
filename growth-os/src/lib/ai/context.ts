import "server-only";
import type { AuthedContext } from "@/lib/supabase/server";
import { addDays, aggregateLogs, logsInRange, type MetricSet } from "@/lib/metrics";
import { evaluateObjective } from "@/lib/objectives";
import { loadWorkspace, type Workspace } from "@/lib/workspace";
import { getClientBundle } from "@/lib/data";
import { METRIC_KEYS, type PerformanceLog } from "@/lib/types";

type SB = AuthedContext["supabase"];

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Compact metric summary for the model: only metrics with values, tagged by origin. */
export function summarizeMetrics(set: MetricSet | null) {
  if (!set) return null;
  const out: Record<string, string | number> = {};
  for (const k of METRIC_KEYS) {
    const m = set[k];
    if (m.value === null) continue;
    const tag = [m.origin === "calculated" ? "calc" : null, m.partial ? "partial" : null].filter(Boolean).join(",");
    out[k] = tag ? `${r2(m.value)} (${tag})` : r2(m.value);
  }
  return Object.keys(out).length ? out : null;
}

export function windowSummary(logs: PerformanceLog[], from: string, to: string) {
  const ls = logsInRange(logs, { from, to });
  return ls.length ? { from, to, logs: ls.length, metrics: summarizeMetrics(aggregateLogs(ls)) } : { from, to, logs: 0, metrics: null, note: "no data logged for this window" };
}

export function portfolioSnapshot(ws: Workspace) {
  const { today } = ws;
  const active = ws.clients.filter((c) => !c.archived_at);
  return {
    today,
    clients: active.map((c) => {
      const camps = ws.campaigns.filter((k) => k.client_id === c.id);
      const cLogs = ws.logs.filter((l) => l.client_id === c.id);
      return {
        client_id: c.id,
        name: c.client_name,
        business: c.business_name,
        status: c.status,
        currency: c.currency,
        primary_objective: c.primary_objective,
        next_follow_up: c.next_follow_up,
        contract_end: c.contract_end,
        objectives: ws.objectives
          .filter((o) => o.client_id === c.id)
          .map((o) => {
            const p = evaluateObjective(o, cLogs, today);
            return { title: o.title, status: p.status, detail: p.explanation };
          }),
        campaigns: camps.map((k) => {
          const kl = cLogs.filter((l) => l.campaign_id === k.id);
          const last = kl.reduce<string | null>((m, l) => (!m || l.period_end > m ? l.period_end : m), null);
          return {
            campaign_id: k.id,
            name: k.name,
            platform: k.platform === "other" ? k.platform_other ?? "other" : k.platform,
            status: k.status,
            last_data_date: last,
            last_7_days: k.status === "active" || k.status === "paused" ? windowSummary(kl, addDays(today, -6), today) : undefined,
            previous_7_days: k.status === "active" ? windowSummary(kl, addDays(today, -13), addDays(today, -7)) : undefined,
          };
        }),
        open_tasks: ws.tasks.filter((t) => t.client_id === c.id).length,
        open_recommendations: ws.openRecommendations.filter((r) => r.client_id === c.id).length,
      };
    }),
    alerts: ws.alerts.map((a) => ({ severity: a.severity, client: a.clientName, title: a.title, detail: a.detail })),
    tasks_without_client: ws.tasks.filter((t) => !t.client_id).map((t) => ({ title: t.title, due: t.due_date, priority: t.priority, status: t.status })),
  };
}

export async function loadPortfolio(sb: SB, today: string) {
  return portfolioSnapshot(await loadWorkspace(sb, today));
}

/** Everything about one client the assistant needs before recommending anything. */
export async function clientDossier(sb: SB, clientId: string, today: string) {
  const b = await getClientBundle(sb, clientId);
  const c = b.client;
  return {
    today,
    client: {
      client_id: c.id,
      name: c.client_name,
      business_name: c.business_name,
      industry: c.industry,
      status: c.status,
      archived: !!c.archived_at,
      currency: c.currency,
      website: c.website,
      social_accounts: c.social_accounts,
      product_service: c.product_service,
      product_price: c.product_price,
      offer: c.offer_description,
      target_audience: c.target_audience,
      target_location: c.target_location,
      ad_platforms: c.ad_platforms,
      monthly_management_fee: c.monthly_fee,
      monthly_ad_budget: c.ad_budget,
      contract: { start: c.contract_start, end: c.contract_end, duration: c.service_duration },
      primary_objective: c.primary_objective,
      secondary_objectives: c.secondary_objectives,
      target_kpis: c.target_kpis,
      current_challenges: c.current_challenges,
      client_expectations: c.client_expectations,
      notes: c.notes,
      next_follow_up: c.next_follow_up,
    },
    objectives: b.objectives.map((o) => ({ ...pick(o, ["id", "title", "metric", "target_type", "target_value", "period_start", "period_end", "actual_source", "is_primary", "notes"]), progress: evaluateObjective(o, b.logs, today) })),
    campaigns: b.campaigns.map((k) => {
      const kl = b.logs.filter((l) => l.campaign_id === k.id);
      return {
        ...pick(k, ["id", "name", "platform", "platform_other", "objective", "status", "start_date", "end_date", "daily_budget", "total_budget", "target_audience", "creative_type", "offer", "landing_page", "strategy", "optimization_goal", "notes"]),
        performance: {
          log_count: kl.length,
          last_data_date: kl[0]?.period_end ?? null,
          last_7_days: windowSummary(kl, addDays(today, -6), today),
          previous_7_days: windowSummary(kl, addDays(today, -13), addDays(today, -7)),
          last_30_days: windowSummary(kl, addDays(today, -29), today),
          all_time: kl.length ? summarizeMetrics(aggregateLogs(kl)) : null,
          creatives: [...new Set(kl.map((l) => l.creative_label).filter(Boolean))],
        },
      };
    }),
    journal: b.decisions.slice(0, 60).map((d) => pick(d, ["id", "decision_date", "campaign_id", "change_type", "is_test", "what_changed", "why_changed", "previous_performance", "expected_result", "actual_result", "lessons_learned", "outcome", "review_date", "recommendation_id"])),
    recommendations: b.recommendations.slice(0, 40).map((r) => pick(r, ["id", "created_at", "campaign_id", "priority", "status", "problem", "likely_cause", "recommended_action", "expected_outcome", "metric_to_monitor", "review_timeframe", "implemented_at", "outcome_notes"])),
    communications: b.comms.slice(0, 40).map((m) => pick(m, ["comm_date", "channel", "direction", "comm_type", "summary", "follow_up_required", "follow_up_date", "follow_up_done"])),
    open_tasks: b.tasks.filter((t) => t.status !== "completed").map((t) => pick(t, ["id", "title", "priority", "due_date", "status", "category", "description"])),
    recently_completed_tasks: b.tasks.filter((t) => t.status === "completed").slice(-20).map((t) => pick(t, ["title", "completed_at", "category"])),
    reports: b.reports.slice(0, 10).map((r) => pick(r, ["id", "title", "report_type", "period_start", "period_end", "status"])),
  };
}

function pick<T extends object, K extends keyof T>(o: T, keys: K[]): Pick<T, K> {
  const out = {} as Pick<T, K>;
  for (const k of keys) if (o[k] !== null && o[k] !== undefined && o[k] !== "") out[k] = o[k];
  return out;
}
