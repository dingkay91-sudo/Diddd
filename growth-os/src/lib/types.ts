// Row types mirroring supabase/migrations. Numeric columns arrive from
// PostgREST as numbers (or strings for very large values) — use num() to read them.

export type ClientStatus = "prospect" | "onboarding" | "active" | "paused" | "completed" | "churned";
export type CampaignStatus = "draft" | "active" | "paused" | "completed" | "under_review";
export type Platform = "meta" | "tiktok" | "google" | "snapchat" | "linkedin" | "other";
export type DataSource = "platform_reported" | "manual" | "screenshot_extracted";
export type TaskStatus = "pending" | "in_progress" | "completed" | "blocked";
export type TaskPriority = "low" | "medium" | "high" | "urgent";
export type TaskCategory =
  | "optimization" | "reporting" | "follow_up" | "creative" | "setup"
  | "client_request" | "analysis" | "admin" | "other";
export type ObjectiveMetric =
  | "leads" | "purchases" | "revenue" | "cpa" | "cost_per_lead" | "roas" | "ctr" | "conversion_rate" | "custom";
export type TargetType = "cumulative" | "at_most" | "at_least";
export type RecommendationStatus = "proposed" | "accepted" | "implemented" | "rejected" | "dismissed";
export type DecisionOutcome = "pending" | "positive" | "negative" | "neutral" | "inconclusive";

type Num = number | string | null;

export interface Client {
  id: string;
  user_id: string;
  client_name: string;
  business_name: string | null;
  industry: string | null;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  website: string | null;
  social_accounts: string | null;
  product_service: string | null;
  product_price: Num;
  offer_description: string | null;
  target_audience: string | null;
  target_location: string | null;
  ad_platforms: string[];
  monthly_fee: Num;
  ad_budget: Num;
  currency: string;
  contract_start: string | null;
  contract_end: string | null;
  service_duration: string | null;
  status: ClientStatus;
  primary_objective: string | null;
  secondary_objectives: string | null;
  target_kpis: string | null;
  current_challenges: string | null;
  client_expectations: string | null;
  notes: string | null;
  next_follow_up: string | null;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ClientObjective {
  id: string;
  client_id: string;
  title: string;
  metric: ObjectiveMetric;
  target_type: TargetType;
  target_value: Num;
  period_start: string | null;
  period_end: string | null;
  actual_source: "ad_metrics" | "manual";
  manual_actual: Num;
  manual_actual_updated_at: string | null;
  is_primary: boolean;
  notes: string | null;
  archived_at: string | null;
  created_at: string;
}

export interface Campaign {
  id: string;
  client_id: string;
  name: string;
  platform: Platform;
  platform_other: string | null;
  objective: string | null;
  status: CampaignStatus;
  start_date: string | null;
  end_date: string | null;
  daily_budget: Num;
  total_budget: Num;
  target_audience: string | null;
  creative_type: string | null;
  offer: string | null;
  landing_page: string | null;
  strategy: string | null;
  optimization_goal: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export const METRIC_KEYS = [
  "spend", "impressions", "reach", "frequency", "cpm", "link_clicks", "ctr", "cpc",
  "landing_page_views", "leads", "cost_per_lead", "add_to_carts", "initiate_checkouts",
  "purchases", "revenue", "cpa", "roas", "conversion_rate",
] as const;
export type MetricKey = (typeof METRIC_KEYS)[number];

export type PerformanceLog = {
  id: string;
  client_id: string;
  campaign_id: string;
  period_start: string;
  period_end: string;
  creative_label: string | null;
  data_source: DataSource;
  screenshot_path: string | null;
  notes: string | null;
  created_at: string;
} & { [K in MetricKey]: Num };

export interface Task {
  id: string;
  client_id: string | null;
  campaign_id: string | null;
  title: string;
  description: string | null;
  priority: TaskPriority;
  due_date: string | null;
  status: TaskStatus;
  category: TaskCategory;
  source: "manual" | "ai";
  completed_at: string | null;
  created_at: string;
}

export interface OptimizationDecision {
  id: string;
  client_id: string;
  campaign_id: string | null;
  decision_date: string;
  change_type: string;
  is_test: boolean;
  what_changed: string;
  why_changed: string | null;
  previous_performance: string | null;
  expected_result: string | null;
  actual_result: string | null;
  lessons_learned: string | null;
  outcome: DecisionOutcome;
  review_date: string | null;
  recommendation_id: string | null;
  created_at: string;
}

export interface AiRecommendation {
  id: string;
  client_id: string;
  campaign_id: string | null;
  problem: string;
  evidence: string | null;
  likely_cause: string | null;
  recommended_action: string;
  rationale: string | null;
  expected_outcome: string | null;
  metric_to_monitor: string | null;
  review_timeframe: string | null;
  priority: "low" | "medium" | "high" | "critical";
  status: RecommendationStatus;
  implemented_at: string | null;
  outcome_notes: string | null;
  created_at: string;
}

export interface ClientCommunication {
  id: string;
  client_id: string;
  comm_date: string;
  channel: string;
  direction: "inbound" | "outbound";
  comm_type: string;
  summary: string;
  follow_up_required: boolean;
  follow_up_date: string | null;
  follow_up_done: boolean;
  created_at: string;
}

export const REPORT_SECTIONS = [
  ["objective", "Client objective"],
  ["work_completed", "Work completed"],
  ["campaign_performance", "Campaign performance"],
  ["key_metrics", "Key metrics"],
  ["tests_conducted", "Tests conducted"],
  ["findings", "Findings"],
  ["challenges", "Challenges"],
  ["optimization_actions", "Optimization actions taken"],
  ["next_plan", "Next period's plan"],
] as const;
export type ReportSectionKey = (typeof REPORT_SECTIONS)[number][0];

export interface Report {
  id: string;
  client_id: string;
  report_type: "weekly" | "monthly" | "custom";
  period_start: string;
  period_end: string;
  title: string;
  sections: Partial<Record<ReportSectionKey, string>>;
  status: "draft" | "final";
  generated_by_ai: boolean;
  created_at: string;
  updated_at: string;
}

export interface ChatConversation {
  id: string;
  client_id: string | null;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface ToolActivity {
  name: string;
  label: string;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  role: "user" | "assistant";
  content: string;
  tool_activity: ToolActivity[];
  created_at: string;
}

export type ProposalKind =
  | "create_task" | "journal_entry" | "journal_result" | "recommendation" | "update_client"
  | "create_objective" | "log_communication" | "update_recommendation_status";

export interface AiProposal {
  id: string;
  conversation_id: string | null;
  kind: ProposalKind;
  summary: string;
  payload: Record<string, unknown>;
  status: "pending" | "approved" | "rejected" | "failed";
  result_id: string | null;
  error: string | null;
  created_at: string;
  resolved_at: string | null;
}

/** Parse a numeric column value; returns null for null/empty/NaN. */
export function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}
