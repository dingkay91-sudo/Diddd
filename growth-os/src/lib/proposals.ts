import "server-only";
import { z } from "zod";
import type { AuthedContext } from "./supabase/server";
import { ClientUpdateSchema } from "./validation";
import type { ProposalKind } from "./types";

const D = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const t = (max = 5000) => z.string().trim().max(max);

/** Schemas for AI-proposed writes. Validated when proposed AND again when approved. */
export const proposalSchemas: Record<ProposalKind, z.ZodType> = {
  create_task: z.object({
    title: t(300).min(1),
    client_id: z.uuid().optional(),
    campaign_id: z.uuid().optional(),
    description: t().optional(),
    priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
    due_date: D.optional(),
    category: z.enum(["optimization", "reporting", "follow_up", "creative", "setup", "client_request", "analysis", "admin", "other"]).default("other"),
  }),
  recommendation: z.object({
    client_id: z.uuid(),
    campaign_id: z.uuid().optional(),
    problem: t().min(1),
    evidence: t().optional(),
    likely_cause: t().optional(),
    recommended_action: t().min(1),
    rationale: t().optional(),
    expected_outcome: t().optional(),
    metric_to_monitor: t(500).optional(),
    review_timeframe: t(200).optional(),
    priority: z.enum(["low", "medium", "high", "critical"]).default("medium"),
  }),
  journal_entry: z.object({
    client_id: z.uuid(),
    campaign_id: z.uuid().optional(),
    decision_date: D,
    change_type: z.enum(["budget", "audience", "creative", "offer", "landing_page", "bidding", "structure", "tracking", "pause", "launch", "test", "other"]).default("other"),
    is_test: z.boolean().default(false),
    what_changed: t().min(1),
    why_changed: t().optional(),
    previous_performance: t().optional(),
    expected_result: t().optional(),
    review_date: D.optional(),
    recommendation_id: z.uuid().optional(),
  }),
  journal_result: z.object({
    decision_id: z.uuid(),
    actual_result: t().optional(),
    lessons_learned: t().optional(),
    outcome: z.enum(["positive", "negative", "neutral", "inconclusive"]),
  }),
  create_objective: z.object({
    client_id: z.uuid(),
    title: t(300).min(1),
    metric: z.enum(["leads", "purchases", "revenue", "cpa", "cost_per_lead", "roas", "ctr", "conversion_rate", "custom"]),
    target_type: z.enum(["cumulative", "at_most", "at_least"]),
    target_value: z.number().min(0),
    period_start: D.optional(),
    period_end: D.optional(),
    actual_source: z.enum(["ad_metrics", "manual"]).default("ad_metrics"),
    notes: t().optional(),
  }),
  update_client: ClientUpdateSchema,
  log_communication: z.object({
    client_id: z.uuid(),
    comm_date: D,
    channel: z.enum(["email", "whatsapp", "call", "meeting", "slack", "sms", "other"]).default("other"),
    direction: z.enum(["inbound", "outbound"]).default("inbound"),
    comm_type: z.enum(["update", "feedback", "request", "approval", "complaint", "objective_change", "other"]).default("update"),
    summary: t(10000).min(1),
    follow_up_required: z.boolean().default(false),
    follow_up_date: D.optional(),
  }),
  update_recommendation_status: z.object({
    recommendation_id: z.uuid(),
    status: z.enum(["accepted", "implemented", "rejected", "dismissed"]),
    outcome_notes: t().optional(),
  }),
};

export const PROPOSAL_LABEL: Record<ProposalKind, string> = {
  create_task: "New task",
  recommendation: "New recommendation",
  journal_entry: "Journal entry",
  journal_result: "Journal result",
  create_objective: "New objective",
  update_client: "Client record update",
  log_communication: "Communication log",
  update_recommendation_status: "Recommendation status",
};

export function describeProposal(kind: ProposalKind, p: Record<string, unknown>): string {
  switch (kind) {
    case "create_task": return `Task: ${p.title}${p.due_date ? ` (due ${p.due_date})` : ""}`;
    case "recommendation": return `Recommendation: ${p.recommended_action}`;
    case "journal_entry": return `Journal: ${p.what_changed}`;
    case "journal_result": return `Record result (${p.outcome}) for a journal entry`;
    case "create_objective": return `Objective: ${p.title}`;
    case "update_client": return `Update client: ${Object.keys((p.changes as object) ?? {}).join(", ")}`;
    case "log_communication": return `Log communication: ${String(p.summary).slice(0, 80)}`;
    case "update_recommendation_status": return `Mark recommendation as ${p.status}`;
  }
}

type SB = AuthedContext["supabase"];

/** Applies an approved proposal. Returns the id of the affected row. */
export async function applyProposal(sb: SB, kind: ProposalKind, payload: unknown, conversationId: string | null): Promise<string> {
  const p = proposalSchemas[kind].parse(payload) as Record<string, unknown>;
  const one = async (q: PromiseLike<{ data: { id: string } | null; error: { message: string } | null }>) => {
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    if (!data) throw new Error("Record not found");
    return data.id;
  };
  switch (kind) {
    case "create_task":
      return one(sb.from("tasks").insert({ ...p, source: "ai" }).select("id").single());
    case "recommendation":
      return one(sb.from("ai_recommendations").insert({ ...p, conversation_id: conversationId }).select("id").single());
    case "journal_entry":
      return one(sb.from("optimization_decisions").insert(p).select("id").single());
    case "journal_result": {
      const { decision_id, ...rest } = p;
      return one(sb.from("optimization_decisions").update(rest).eq("id", decision_id as string).select("id").single());
    }
    case "create_objective":
      return one(sb.from("client_objectives").insert(p).select("id").single());
    case "update_client": {
      const { client_id, changes } = p as { client_id: string; changes: Record<string, unknown> };
      return one(sb.from("clients").update(changes).eq("id", client_id).select("id").single());
    }
    case "log_communication":
      return one(sb.from("client_communications").insert(p).select("id").single());
    case "update_recommendation_status": {
      const { recommendation_id, status, outcome_notes } = p as { recommendation_id: string; status: string; outcome_notes?: string };
      return one(
        sb.from("ai_recommendations")
          .update({ status, ...(outcome_notes ? { outcome_notes } : {}), implemented_at: status === "implemented" ? new Date().toISOString() : null })
          .eq("id", recommendation_id)
          .select("id")
          .single(),
      );
    }
  }
}
