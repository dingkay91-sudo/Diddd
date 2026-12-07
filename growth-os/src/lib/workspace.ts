import "server-only";
import type { AuthedContext } from "./supabase/server";
import { addDays } from "./metrics";
import { buildAlerts } from "./insights";
import type { AiRecommendation, Campaign, Client, ClientCommunication, ClientObjective, OptimizationDecision, PerformanceLog, Task } from "./types";

type SB = AuthedContext["supabase"];

/** Loads everything needed for alerts, the dashboard and the AI portfolio view. */
export async function loadWorkspace(sb: SB, today: string, logDays = 120) {
  const [clients, campaigns, logs, objectives, tasks, followUps, decisions, recs] = await Promise.all([
    sb.from("clients").select("*").order("client_name"),
    sb.from("campaigns").select("*"),
    sb.from("performance_logs").select("*").gte("period_start", addDays(today, -logDays)).order("period_start", { ascending: false }).limit(5000),
    sb.from("client_objectives").select("*").is("archived_at", null),
    sb.from("tasks").select("*").neq("status", "completed"),
    sb.from("client_communications").select("*").eq("follow_up_required", true).eq("follow_up_done", false),
    sb.from("optimization_decisions").select("*").order("decision_date", { ascending: false }).limit(500),
    sb.from("ai_recommendations").select("*").in("status", ["proposed", "accepted"]),
  ]);
  for (const r of [clients, campaigns, logs, objectives, tasks, followUps, decisions, recs]) {
    if (r.error) throw new Error(`Failed to load workspace: ${r.error.message}`);
  }
  const data = {
    today,
    clients: clients.data as Client[],
    campaigns: campaigns.data as Campaign[],
    logs: logs.data as PerformanceLog[],
    objectives: objectives.data as ClientObjective[],
    tasks: tasks.data as Task[],
    followUps: followUps.data as ClientCommunication[],
    decisions: decisions.data as OptimizationDecision[],
    openRecommendations: recs.data as AiRecommendation[],
  };
  return { ...data, alerts: buildAlerts(data) };
}

export type Workspace = Awaited<ReturnType<typeof loadWorkspace>>;
