import "server-only";
import { notFound } from "next/navigation";
import type { AuthedContext } from "./supabase/server";
import type {
  AiProposal, AiRecommendation, Campaign, ChatConversation, Client, ClientCommunication, ClientObjective,
  OptimizationDecision, PerformanceLog, Report, Task,
} from "./types";

type SB = AuthedContext["supabase"];

function unwrap<T>(res: { data: unknown; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`Failed to load ${what}: ${res.error.message}`);
  return res.data as T;
}

export type CampaignWithClient = Campaign & { clients: { client_name: string; currency: string } | null };
export type TaskWithRefs = Task & { clients: { client_name: string } | null; campaigns: { name: string } | null };

export async function listClients(sb: SB, opts: { archived?: boolean; q?: string; status?: string } = {}) {
  let q = sb.from("clients").select("*").order("client_name");
  q = opts.archived ? q.not("archived_at", "is", null) : q.is("archived_at", null);
  if (opts.status) q = q.eq("status", opts.status);
  if (opts.q) {
    const term = opts.q.replace(/[%,()]/g, " ").trim();
    if (term) q = q.or(`client_name.ilike.%${term}%,business_name.ilike.%${term}%,industry.ilike.%${term}%`);
  }
  return unwrap<Client[]>(await q, "clients");
}

export async function clientOptions(sb: SB) {
  return unwrap<Pick<Client, "id" | "client_name">[]>(
    await sb.from("clients").select("id, client_name").is("archived_at", null).order("client_name"),
    "clients",
  );
}

export async function campaignOptions(sb: SB) {
  return unwrap<Pick<Campaign, "id" | "name" | "client_id" | "status">[]>(
    await sb.from("campaigns").select("id, name, client_id, status").order("name"),
    "campaigns",
  );
}

export async function getClient(sb: SB, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const res = await sb.from("clients").select("*").eq("id", id).maybeSingle();
  const c = unwrap<Client | null>(res, "client");
  if (!c) notFound();
  return c;
}

export async function getClientBundle(sb: SB, id: string) {
  const client = await getClient(sb, id);
  const [objectives, campaigns, logs, tasks, decisions, recommendations, comms, reports] = await Promise.all([
    sb.from("client_objectives").select("*").eq("client_id", id).is("archived_at", null).order("is_primary", { ascending: false }).order("created_at"),
    sb.from("campaigns").select("*").eq("client_id", id).order("created_at", { ascending: false }),
    sb.from("performance_logs").select("*").eq("client_id", id).order("period_start", { ascending: false }).limit(1000),
    sb.from("tasks").select("*").eq("client_id", id).order("due_date", { ascending: true, nullsFirst: false }),
    sb.from("optimization_decisions").select("*").eq("client_id", id).order("decision_date", { ascending: false }),
    sb.from("ai_recommendations").select("*").eq("client_id", id).order("created_at", { ascending: false }),
    sb.from("client_communications").select("*").eq("client_id", id).order("comm_date", { ascending: false }),
    sb.from("reports").select("id, title, report_type, period_start, period_end, status, created_at, updated_at, generated_by_ai").eq("client_id", id).order("period_end", { ascending: false }),
  ]);
  return {
    client,
    objectives: unwrap<ClientObjective[]>(objectives, "objectives"),
    campaigns: unwrap<Campaign[]>(campaigns, "campaigns"),
    logs: unwrap<PerformanceLog[]>(logs, "performance"),
    tasks: unwrap<Task[]>(tasks, "tasks"),
    decisions: unwrap<OptimizationDecision[]>(decisions, "journal"),
    recommendations: unwrap<AiRecommendation[]>(recommendations, "recommendations"),
    comms: unwrap<ClientCommunication[]>(comms, "communications"),
    reports: unwrap<Report[]>(reports, "reports"),
  };
}

export async function listCampaigns(sb: SB, opts: { status?: string; platform?: string; clientId?: string; q?: string } = {}) {
  let q = sb.from("campaigns").select("*, clients(client_name, currency)").order("updated_at", { ascending: false });
  if (opts.status) q = q.eq("status", opts.status);
  if (opts.platform) q = q.eq("platform", opts.platform);
  if (opts.clientId) q = q.eq("client_id", opts.clientId);
  if (opts.q) {
    const term = opts.q.replace(/[%,()]/g, " ").trim();
    if (term) q = q.ilike("name", `%${term}%`);
  }
  return unwrap<CampaignWithClient[]>(await q, "campaigns");
}

export async function getCampaign(sb: SB, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const c = unwrap<CampaignWithClient | null>(await sb.from("campaigns").select("*, clients(client_name, currency)").eq("id", id).maybeSingle(), "campaign");
  if (!c) notFound();
  const [logs, decisions, recs, tasks] = await Promise.all([
    sb.from("performance_logs").select("*").eq("campaign_id", id).order("period_start", { ascending: false }),
    sb.from("optimization_decisions").select("*").eq("campaign_id", id).order("decision_date", { ascending: false }),
    sb.from("ai_recommendations").select("*").eq("campaign_id", id).order("created_at", { ascending: false }),
    sb.from("tasks").select("*").eq("campaign_id", id).order("due_date"),
  ]);
  return {
    campaign: c,
    logs: unwrap<PerformanceLog[]>(logs, "performance"),
    decisions: unwrap<OptimizationDecision[]>(decisions, "journal"),
    recommendations: unwrap<AiRecommendation[]>(recs, "recommendations"),
    tasks: unwrap<Task[]>(tasks, "tasks"),
  };
}

export async function listLogs(sb: SB, opts: { clientId?: string; campaignId?: string; from?: string; to?: string; limit?: number } = {}) {
  let q = sb.from("performance_logs").select("*").order("period_start", { ascending: false }).limit(opts.limit ?? 2000);
  if (opts.clientId) q = q.eq("client_id", opts.clientId);
  if (opts.campaignId) q = q.eq("campaign_id", opts.campaignId);
  if (opts.from) q = q.gte("period_start", opts.from);
  if (opts.to) q = q.lte("period_end", opts.to);
  return unwrap<PerformanceLog[]>(await q, "performance logs");
}

export async function listTasks(sb: SB, opts: { status?: string[]; clientId?: string; includeCompleted?: boolean } = {}) {
  let q = sb
    .from("tasks")
    .select("*, clients(client_name), campaigns(name)")
    .order("due_date", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });
  if (opts.status?.length) q = q.in("status", opts.status);
  else if (!opts.includeCompleted) q = q.neq("status", "completed");
  if (opts.clientId) q = q.eq("client_id", opts.clientId);
  return unwrap<TaskWithRefs[]>(await q, "tasks");
}

export async function listObjectives(sb: SB) {
  return unwrap<(ClientObjective & { clients: { client_name: string; archived_at: string | null } | null })[]>(
    await sb.from("client_objectives").select("*, clients(client_name, archived_at)").is("archived_at", null),
    "objectives",
  );
}

export async function listReports(sb: SB, clientId?: string) {
  let q = sb.from("reports").select("*, clients(client_name)").order("period_end", { ascending: false });
  if (clientId) q = q.eq("client_id", clientId);
  return unwrap<(Report & { clients: { client_name: string } | null })[]>(await q, "reports");
}

export async function getReport(sb: SB, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const r = unwrap<(Report & { clients: { client_name: string; business_name: string | null } | null }) | null>(
    await sb.from("reports").select("*, clients(client_name, business_name)").eq("id", id).maybeSingle(),
    "report",
  );
  if (!r) notFound();
  return r;
}

export async function listConversations(sb: SB) {
  return unwrap<(ChatConversation & { clients: { client_name: string } | null })[]>(
    await sb.from("chat_conversations").select("*, clients(client_name)").order("updated_at", { ascending: false }).limit(100),
    "conversations",
  );
}

export async function pendingProposals(sb: SB, conversationId?: string) {
  let q = sb.from("ai_proposals").select("*").order("created_at");
  if (conversationId) q = q.eq("conversation_id", conversationId);
  else q = q.eq("status", "pending");
  return unwrap<AiProposal[]>(await q, "proposals");
}

export async function openFollowUps(sb: SB) {
  return unwrap<(ClientCommunication & { clients: { client_name: string } | null })[]>(
    await sb
      .from("client_communications")
      .select("*, clients(client_name)")
      .eq("follow_up_required", true)
      .eq("follow_up_done", false)
      .order("follow_up_date", { ascending: true, nullsFirst: false }),
    "follow-ups",
  );
}
