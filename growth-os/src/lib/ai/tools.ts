import "server-only";
import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { AuthedContext } from "@/lib/supabase/server";
import { aggregateLogs, computeLogMetrics, logsInRange, presetRanges } from "@/lib/metrics";
import { listLogs } from "@/lib/data";
import { loadWorkspace } from "@/lib/workspace";
import { proposalSchemas, describeProposal } from "@/lib/proposals";
import type { ProposalKind } from "@/lib/types";
import { clientDossier, portfolioSnapshot, summarizeMetrics } from "./context";

type Tool = Anthropic.Beta.BetaTool;
type Ctx = AuthedContext & { today: string; conversationId: string };
export interface ToolOutcome {
  content: string;
  isError?: boolean;
  proposal?: { id: string; kind: ProposalKind; summary: string; payload: Record<string, unknown> };
}

const uuid = { type: "string", description: "UUID from a previous tool result" } as const;
const date = { type: "string", description: "YYYY-MM-DD" } as const;
const str = (description: string) => ({ type: "string", description }) as const;

function tool(name: string, description: string, properties: Record<string, unknown>, required: string[] = []): Tool {
  return { name, description, input_schema: { type: "object", properties, required, additionalProperties: false }, eager_input_streaming: true };
}

// --------------------------------------------------------------------------
// Tool definitions (order is fixed so the prompt prefix stays cacheable)
// --------------------------------------------------------------------------
export const TOOLS: Tool[] = [
  tool("get_portfolio_overview", "All active clients with status, objective progress, campaign status, last-7-day vs previous-7-day metrics, rule-based alerts and open task counts. Use for cross-client questions ('update on all my clients', 'what should I work on today').", {}),
  tool("get_client_dossier", "Full record for one client: business context, objectives with progress, every campaign with setup and performance summaries, campaign journal (past decisions, tests, results, lessons), recommendations and their status, communications, tasks and reports. Read this before analysing or recommending anything for a client.", { client_id: uuid }, ["client_id"]),
  tool("get_performance", "Performance logs for a campaign or client, grouped by day, creative, campaign, or as one total. Values are tagged 'calc' when calculated by the app and 'partial' when some logs lacked the input.", {
    client_id: uuid,
    campaign_id: uuid,
    from: date,
    to: date,
    group_by: { type: "string", enum: ["day", "creative", "campaign", "total", "log"], description: "Default 'day'" },
  }),
  tool("compare_periods", "Compare a campaign's or client's metrics between two periods. Use a preset (day = today vs yesterday, week = this week vs last week same days, last7, month, last30) or explicit ranges.", {
    client_id: uuid,
    campaign_id: uuid,
    preset: { type: "string", enum: ["day", "week", "last7", "month", "last30"] },
    current_from: date, current_to: date, previous_from: date, previous_to: date,
  }),
  tool("search_history", "Keyword search across the campaign journal, recommendations and client communications (e.g. 'lookalike', 'price', 'UGC') to answer 'what have we tried already?'.", { query: str("Keyword(s)"), client_id: uuid }, ["query"]),
  tool("list_tasks", "Tasks, optionally filtered by client and status. Defaults to all open tasks.", {
    client_id: uuid,
    status: { type: "array", items: { type: "string", enum: ["pending", "in_progress", "completed", "blocked"] } },
  }),

  // ---- Proposals: nothing is written until the user approves -------------
  tool("propose_task", "Propose a task. Creates a pending proposal the user must approve — nothing is saved yet.", {
    title: str("Short, actionable title"), client_id: uuid, campaign_id: uuid, description: str("Details / acceptance criteria"),
    priority: { type: "string", enum: ["low", "medium", "high", "urgent"] }, due_date: date,
    category: { type: "string", enum: ["optimization", "reporting", "follow_up", "creative", "setup", "client_request", "analysis", "admin", "other"] },
  }, ["title"]),
  tool("propose_recommendation", "Propose a tracked optimization recommendation (all fields should be specific and evidence-based). Pending until the user approves.", {
    client_id: uuid, campaign_id: uuid,
    problem: str("Problem identified"), evidence: str("Supporting evidence with numbers and dates"), likely_cause: str("Likely root cause"),
    recommended_action: str("Specific action"), rationale: str("Why this is appropriate"), expected_outcome: str("Expected outcome"),
    metric_to_monitor: str("Metric to monitor"), review_timeframe: str("e.g. 5–7 days"),
    priority: { type: "string", enum: ["low", "medium", "high", "critical"] },
  }, ["client_id", "problem", "recommended_action"]),
  tool("propose_journal_entry", "Propose logging a campaign change/test in the campaign journal (e.g. when the user says they made a change). Pending until approved.", {
    client_id: uuid, campaign_id: uuid, decision_date: date,
    change_type: { type: "string", enum: ["budget", "audience", "creative", "offer", "landing_page", "bidding", "structure", "tracking", "pause", "launch", "test", "other"] },
    is_test: { type: "boolean" }, what_changed: str("What changed"), why_changed: str("Why"), previous_performance: str("Performance before the change"),
    expected_result: str("Expected result"), review_date: date, recommendation_id: uuid,
  }, ["client_id", "decision_date", "what_changed"]),
  tool("propose_journal_result", "Propose recording the actual result / lessons for an existing journal entry. Pending until approved.", {
    decision_id: uuid, actual_result: str("What actually happened, with numbers"), lessons_learned: str("Lessons"),
    outcome: { type: "string", enum: ["positive", "negative", "neutral", "inconclusive"] },
  }, ["decision_id", "outcome"]),
  tool("propose_objective", "Propose a measurable client objective. Pending until approved.", {
    client_id: uuid, title: str("e.g. Generate 100 qualified leads in December"),
    metric: { type: "string", enum: ["leads", "purchases", "revenue", "cpa", "cost_per_lead", "roas", "ctr", "conversion_rate", "custom"] },
    target_type: { type: "string", enum: ["cumulative", "at_most", "at_least"] }, target_value: { type: "number" },
    period_start: date, period_end: date, actual_source: { type: "string", enum: ["ad_metrics", "manual"] }, notes: str("Notes"),
  }, ["client_id", "title", "metric", "target_type", "target_value"]),
  tool("propose_client_update", "Propose changes to a client's stored record (status, objectives text, challenges, expectations, notes, next follow-up, offer, audience). Pending until approved.", {
    client_id: uuid,
    changes: {
      type: "object",
      additionalProperties: false,
      properties: {
        status: { type: "string", enum: ["prospect", "onboarding", "active", "paused", "completed", "churned"] },
        primary_objective: { type: "string" }, secondary_objectives: { type: "string" }, target_kpis: { type: "string" },
        current_challenges: { type: "string" }, client_expectations: { type: "string" }, notes: { type: "string" },
        next_follow_up: date, offer_description: { type: "string" }, target_audience: { type: "string" },
      },
    },
  }, ["client_id", "changes"]),
  tool("propose_communication_log", "Propose logging a client communication (feedback, request, approval…) the user told you about. Pending until approved.", {
    client_id: uuid, comm_date: date,
    channel: { type: "string", enum: ["email", "whatsapp", "call", "meeting", "slack", "sms", "other"] },
    direction: { type: "string", enum: ["inbound", "outbound"] },
    comm_type: { type: "string", enum: ["update", "feedback", "request", "approval", "complaint", "objective_change", "other"] },
    summary: str("Summary"), follow_up_required: { type: "boolean" }, follow_up_date: date,
  }, ["client_id", "comm_date", "summary"]),
  tool("propose_recommendation_status", "Propose updating a recommendation's implementation status (e.g. the user says they implemented it). Pending until approved.", {
    recommendation_id: uuid, status: { type: "string", enum: ["accepted", "implemented", "rejected", "dismissed"] }, outcome_notes: str("Outcome so far"),
  }, ["recommendation_id", "status"]),
];

export const TOOL_LABELS: Record<string, string> = {
  get_portfolio_overview: "Reviewed all clients",
  get_client_dossier: "Read client record & history",
  get_performance: "Pulled performance data",
  compare_periods: "Compared periods",
  search_history: "Searched past decisions",
  list_tasks: "Checked tasks",
  propose_task: "Proposed a task",
  propose_recommendation: "Proposed a recommendation",
  propose_journal_entry: "Proposed a journal entry",
  propose_journal_result: "Proposed a journal result",
  propose_objective: "Proposed an objective",
  propose_client_update: "Proposed a client update",
  propose_communication_log: "Proposed a communication log",
  propose_recommendation_status: "Proposed a status update",
};

const PROPOSAL_TOOL_KIND: Record<string, ProposalKind> = {
  propose_task: "create_task",
  propose_recommendation: "recommendation",
  propose_journal_entry: "journal_entry",
  propose_journal_result: "journal_result",
  propose_objective: "create_objective",
  propose_client_update: "update_client",
  propose_communication_log: "log_communication",
  propose_recommendation_status: "update_recommendation_status",
};

// --------------------------------------------------------------------------
// Execution
// --------------------------------------------------------------------------
const Scope = z.object({ client_id: z.uuid().optional(), campaign_id: z.uuid().optional() });
const D = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const READ_SCHEMAS = {
  get_portfolio_overview: z.object({}),
  get_client_dossier: z.object({ client_id: z.uuid() }),
  get_performance: Scope.extend({ from: D.optional(), to: D.optional(), group_by: z.enum(["day", "creative", "campaign", "total", "log"]).optional() }),
  compare_periods: Scope.extend({ preset: z.enum(["day", "week", "last7", "month", "last30"]).optional(), current_from: D.optional(), current_to: D.optional(), previous_from: D.optional(), previous_to: D.optional() }),
  search_history: z.object({ query: z.string().min(1).max(200), client_id: z.uuid().optional() }),
  list_tasks: z.object({ client_id: z.uuid().optional(), status: z.array(z.enum(["pending", "in_progress", "completed", "blocked"])).optional() }),
};

const json = (v: unknown) => JSON.stringify(v);
const err = (message: string): ToolOutcome => ({ content: json({ error: message }), isError: true });

export async function executeTool(name: string, rawInput: unknown, ctx: Ctx): Promise<ToolOutcome> {
  try {
    if (name in PROPOSAL_TOOL_KIND) return await createProposal(PROPOSAL_TOOL_KIND[name], rawInput, ctx);
    const schema = READ_SCHEMAS[name as keyof typeof READ_SCHEMAS];
    if (!schema) return err(`Unknown tool ${name}`);
    const parsed = schema.safeParse(rawInput ?? {});
    if (!parsed.success) return err(`Invalid input: ${z.prettifyError(parsed.error)}`);
    const input = parsed.data as Record<string, unknown>;
    const sb = ctx.supabase;

    switch (name) {
      case "get_portfolio_overview":
        return { content: json(portfolioSnapshot(await loadWorkspace(sb, ctx.today))) };

      case "get_client_dossier":
        return { content: json(await clientDossier(sb, input.client_id as string, ctx.today)) };

      case "get_performance": {
        const i = input as z.infer<typeof READ_SCHEMAS.get_performance>;
        if (!i.client_id && !i.campaign_id) return err("Provide client_id or campaign_id");
        const logs = await listLogs(sb, { clientId: i.client_id, campaignId: i.campaign_id, from: i.from, to: i.to, limit: 1500 });
        if (logs.length === 0) return { content: json({ logs: 0, note: "No performance data logged for this scope/period. Ask the user to log it." }) };
        const group = i.group_by ?? "day";
        const groups = new Map<string, typeof logs>();
        const keyOf = (l: (typeof logs)[number]) =>
          group === "day" ? (l.period_start === l.period_end ? l.period_start : `${l.period_start}..${l.period_end}`)
          : group === "creative" ? (l.creative_label ?? "(unlabelled)")
          : group === "campaign" ? l.campaign_id
          : group === "log" ? l.id : "total";
        for (const l of logs) groups.set(keyOf(l), [...(groups.get(keyOf(l)) ?? []), l]);
        let names: Map<string, string> | null = null;
        if (group === "campaign") {
          const { data } = await sb.from("campaigns").select("id, name").in("id", [...groups.keys()]);
          names = new Map((data ?? []).map((x) => [x.id, x.name]));
        }
        const rows = [...groups.entries()]
          .sort(([a], [b]) => a.localeCompare(b))
          .slice(-120)
          .map(([k, ls]) => ({
            [group]: names?.get(k) ?? k,
            logs: ls.length,
            sources: [...new Set(ls.map((l) => l.data_source))],
            metrics: summarizeMetrics(group === "log" ? computeLogMetrics(ls[0]) : aggregateLogs(ls)),
            ...(group === "log" ? { period: `${ls[0].period_start}..${ls[0].period_end}`, creative: ls[0].creative_label, notes: ls[0].notes } : {}),
          }));
        return { content: json({ group_by: group, rows }) };
      }

      case "compare_periods": {
        const i = input as z.infer<typeof READ_SCHEMAS.compare_periods>;
        if (!i.client_id && !i.campaign_id) return err("Provide client_id or campaign_id");
        let cur: { from: string; to: string; label: string };
        let prev: { from: string; to: string; label: string };
        if (i.current_from && i.current_to && i.previous_from && i.previous_to) {
          cur = { from: i.current_from, to: i.current_to, label: "current" };
          prev = { from: i.previous_from, to: i.previous_to, label: "previous" };
        } else {
          [cur, prev] = presetRanges(i.preset ?? "last7", ctx.today);
        }
        const logs = await listLogs(sb, { clientId: i.client_id, campaignId: i.campaign_id, from: prev.from < cur.from ? prev.from : cur.from });
        const a = logsInRange(logs, cur);
        const b = logsInRange(logs, prev);
        return {
          content: json({
            current: { ...cur, logs: a.length, metrics: a.length ? summarizeMetrics(aggregateLogs(a)) : null },
            previous: { ...prev, logs: b.length, metrics: b.length ? summarizeMetrics(aggregateLogs(b)) : null },
            note: a.length === 0 || b.length === 0 ? "One period has no logged data — comparison incomplete." : undefined,
          }),
        };
      }

      case "search_history": {
        const i = input as z.infer<typeof READ_SCHEMAS.search_history>;
        const term = `%${i.query.replace(/[%,()]/g, " ").trim()}%`;
        let dq = sb.from("optimization_decisions").select("id, client_id, campaign_id, decision_date, change_type, what_changed, why_changed, actual_result, lessons_learned, outcome").or(`what_changed.ilike.${term},why_changed.ilike.${term},actual_result.ilike.${term},lessons_learned.ilike.${term},expected_result.ilike.${term}`);
        let rq = sb.from("ai_recommendations").select("id, client_id, campaign_id, created_at, problem, recommended_action, status, outcome_notes").or(`problem.ilike.${term},recommended_action.ilike.${term},likely_cause.ilike.${term},outcome_notes.ilike.${term}`);
        let mq = sb.from("client_communications").select("client_id, comm_date, comm_type, summary").ilike("summary", term);
        if (i.client_id) {
          dq = dq.eq("client_id", i.client_id);
          rq = rq.eq("client_id", i.client_id);
          mq = mq.eq("client_id", i.client_id);
        }
        const [d, r, m] = await Promise.all([dq.limit(30), rq.limit(30), mq.limit(30)]);
        return { content: json({ journal: d.data ?? [], recommendations: r.data ?? [], communications: m.data ?? [] }) };
      }

      case "list_tasks": {
        const i = input as z.infer<typeof READ_SCHEMAS.list_tasks>;
        let q = sb.from("tasks").select("id, title, client_id, campaign_id, priority, due_date, status, category, description, completed_at").order("due_date", { nullsFirst: false });
        if (i.client_id) q = q.eq("client_id", i.client_id);
        q = i.status?.length ? q.in("status", i.status) : q.neq("status", "completed");
        const { data, error } = await q.limit(200);
        if (error) return err(error.message);
        return { content: json({ today: ctx.today, tasks: data }) };
      }
    }
    return err(`Unhandled tool ${name}`);
  } catch (e) {
    return err(e instanceof Error ? e.message : "Tool failed");
  }
}

async function createProposal(kind: ProposalKind, raw: unknown, ctx: Ctx): Promise<ToolOutcome> {
  const parsed = proposalSchemas[kind].safeParse(raw);
  if (!parsed.success) return err(`Invalid proposal: ${z.prettifyError(parsed.error)}`);
  const payload = parsed.data as Record<string, unknown>;

  // Make sure referenced records exist (RLS limits this to the user's own data).
  for (const [col, table] of [["client_id", "clients"], ["campaign_id", "campaigns"], ["recommendation_id", "ai_recommendations"], ["decision_id", "optimization_decisions"]] as const) {
    const id = payload[col];
    if (typeof id === "string") {
      const { data } = await ctx.supabase.from(table).select("id").eq("id", id).maybeSingle();
      if (!data) return err(`${col} ${id} was not found. Use an ID from a tool result.`);
    }
  }

  const summary = describeProposal(kind, payload);
  const { data, error } = await ctx.supabase
    .from("ai_proposals")
    .insert({ kind, payload, summary, conversation_id: ctx.conversationId })
    .select("id")
    .single();
  if (error) return err(error.message);
  return {
    content: json({ proposal_id: data.id, status: "pending_user_approval", note: "Not saved yet. The user will approve or reject this in the interface." }),
    proposal: { id: data.id, kind, summary, payload },
  };
}
