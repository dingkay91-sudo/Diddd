import { z } from "zod";
import { METRIC_KEYS } from "./types";

const blank = (v: unknown) => v === undefined || v === null || (typeof v === "string" && v.trim() === "");

export const optText = (max = 5000) =>
  z.preprocess((v) => (blank(v) ? null : String(v).trim()), z.string().max(max).nullable()).optional().transform((v) => v ?? null);
export const reqText = (label: string, max = 500) =>
  z.preprocess((v) => (v == null ? "" : String(v).trim()), z.string().min(1, `${label} is required`).max(max));
export const optNum = (opts: { min?: number; int?: boolean } = { min: 0 }) =>
  z
    .preprocess((v) => {
      if (blank(v)) return null;
      const n = Number(String(v).replace(/[, ]/g, ""));
      return Number.isFinite(n) ? n : NaN;
    }, z.number({ error: "Must be a number" }).refine((n) => !opts.int || Number.isInteger(n), "Must be a whole number").refine((n) => opts.min === undefined || n >= opts.min, `Must be ≥ ${opts.min}`).nullable())
    .optional()
    .transform((v) => v ?? null);
export const optDate = () =>
  z.preprocess((v) => (blank(v) ? null : String(v)), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD").nullable()).optional().transform((v) => v ?? null);
export const reqDate = (label: string) => z.string({ error: `${label} is required` }).regex(/^\d{4}-\d{2}-\d{2}$/, `${label} is required`);
export const optUuid = () => z.preprocess((v) => (blank(v) ? null : v), z.uuid().nullable()).optional().transform((v) => v ?? null);
const bool = () => z.preprocess((v) => v === true || v === "on" || v === "true", z.boolean());

export const ClientSchema = z
  .object({
    client_name: reqText("Client name", 200),
    business_name: optText(200),
    industry: optText(200),
    contact_name: optText(200),
    contact_email: z.preprocess((v) => (blank(v) ? null : String(v).trim()), z.email("Invalid email").nullable()).optional().transform((v) => v ?? null),
    contact_phone: optText(100),
    website: optText(500),
    social_accounts: optText(2000),
    product_service: optText(2000),
    product_price: optNum(),
    offer_description: optText(),
    target_audience: optText(),
    target_location: optText(500),
    ad_platforms: z.array(z.string()).default([]),
    monthly_fee: optNum(),
    ad_budget: optNum(),
    currency: z.preprocess((v) => (blank(v) ? "USD" : String(v).toUpperCase().trim()), z.string().regex(/^[A-Z]{3}$/, "3-letter currency code")),
    contract_start: optDate(),
    contract_end: optDate(),
    service_duration: optText(200),
    status: z.enum(["prospect", "onboarding", "active", "paused", "completed", "churned"]).default("active"),
    primary_objective: optText(),
    secondary_objectives: optText(),
    target_kpis: optText(),
    current_challenges: optText(),
    client_expectations: optText(),
    notes: optText(10000),
    next_follow_up: optDate(),
  })
  .refine((d) => !d.contract_start || !d.contract_end || d.contract_end >= d.contract_start, {
    path: ["contract_end"],
    message: "End date must be after start date",
  });

/** Fields the assistant may propose to change on a client record. */
export const ClientUpdateSchema = z.object({
  client_id: z.uuid(),
  changes: z
    .object({
      status: z.enum(["prospect", "onboarding", "active", "paused", "completed", "churned"]),
      primary_objective: z.string().max(5000),
      secondary_objectives: z.string().max(5000),
      target_kpis: z.string().max(5000),
      current_challenges: z.string().max(5000),
      client_expectations: z.string().max(5000),
      notes: z.string().max(10000),
      next_follow_up: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      offer_description: z.string().max(5000),
      target_audience: z.string().max(5000),
    })
    .partial()
    .refine((c) => Object.keys(c).length > 0, "No changes"),
});

export const ObjectiveSchema = z
  .object({
    client_id: z.uuid(),
    title: reqText("Title", 300),
    metric: z.enum(["leads", "purchases", "revenue", "cpa", "cost_per_lead", "roas", "ctr", "conversion_rate", "custom"]),
    target_type: z.enum(["cumulative", "at_most", "at_least"]),
    target_value: z.preprocess((v) => (blank(v) ? NaN : Number(v)), z.number({ error: "Target is required" }).min(0)),
    period_start: optDate(),
    period_end: optDate(),
    actual_source: z.enum(["ad_metrics", "manual"]).default("ad_metrics"),
    manual_actual: optNum({}),
    is_primary: bool().default(false),
    notes: optText(),
  })
  .refine((d) => !d.period_start || !d.period_end || d.period_end >= d.period_start, { path: ["period_end"], message: "End must be after start" })
  .transform((d) => (d.metric === "custom" ? { ...d, actual_source: "manual" as const } : d));

export const CampaignSchema = z
  .object({
    client_id: z.uuid({ error: "Choose a client" }),
    name: reqText("Campaign name", 300),
    platform: z.enum(["meta", "tiktok", "google", "snapchat", "linkedin", "other"]),
    platform_other: optText(100),
    objective: optText(300),
    status: z.enum(["draft", "active", "paused", "completed", "under_review"]).default("draft"),
    start_date: optDate(),
    end_date: optDate(),
    daily_budget: optNum(),
    total_budget: optNum(),
    target_audience: optText(),
    creative_type: optText(300),
    offer: optText(),
    landing_page: optText(1000),
    strategy: optText(10000),
    optimization_goal: optText(300),
    notes: optText(10000),
  })
  .refine((d) => !d.start_date || !d.end_date || d.end_date >= d.start_date, { path: ["end_date"], message: "End must be after start" });

const metricFields = Object.fromEntries(
  METRIC_KEYS.map((k) => [
    k,
    ["impressions", "reach", "link_clicks", "landing_page_views", "leads", "add_to_carts", "initiate_checkouts", "purchases"].includes(k)
      ? optNum({ min: 0, int: true })
      : optNum({ min: 0 }),
  ]),
) as Record<(typeof METRIC_KEYS)[number], ReturnType<typeof optNum>>;

export const PerformanceLogSchema = z
  .object({
    campaign_id: z.uuid({ error: "Choose a campaign" }),
    period_start: reqDate("Start date"),
    period_end: reqDate("End date"),
    creative_label: optText(300),
    data_source: z.enum(["platform_reported", "manual", "screenshot_extracted"]),
    notes: optText(5000),
    ...metricFields,
  })
  .refine((d) => d.period_end >= d.period_start, { path: ["period_end"], message: "End must be on/after start" })
  .refine((d) => METRIC_KEYS.some((k) => d[k] !== null), { path: ["spend"], message: "Enter at least one metric" });

export const TaskSchema = z.object({
  title: reqText("Title", 300),
  client_id: optUuid(),
  campaign_id: optUuid(),
  description: optText(),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
  due_date: optDate(),
  status: z.enum(["pending", "in_progress", "completed", "blocked"]).default("pending"),
  category: z.enum(["optimization", "reporting", "follow_up", "creative", "setup", "client_request", "analysis", "admin", "other"]).default("other"),
});

export const DecisionSchema = z.object({
  client_id: z.uuid({ error: "Choose a client" }),
  campaign_id: optUuid(),
  decision_date: reqDate("Date"),
  change_type: z.enum(["budget", "audience", "creative", "offer", "landing_page", "bidding", "structure", "tracking", "pause", "launch", "test", "other"]).default("other"),
  is_test: bool().default(false),
  what_changed: reqText("What changed", 5000),
  why_changed: optText(),
  previous_performance: optText(),
  expected_result: optText(),
  actual_result: optText(),
  lessons_learned: optText(),
  outcome: z.enum(["pending", "positive", "negative", "neutral", "inconclusive"]).default("pending"),
  review_date: optDate(),
  recommendation_id: optUuid(),
});

export const RecommendationSchema = z.object({
  client_id: z.uuid(),
  campaign_id: optUuid(),
  problem: reqText("Problem", 5000),
  evidence: optText(),
  likely_cause: optText(),
  recommended_action: reqText("Recommended action", 5000),
  rationale: optText(),
  expected_outcome: optText(),
  metric_to_monitor: optText(500),
  review_timeframe: optText(200),
  priority: z.enum(["low", "medium", "high", "critical"]).default("medium"),
});

export const CommunicationSchema = z.object({
  client_id: z.uuid(),
  comm_date: reqDate("Date"),
  channel: z.enum(["email", "whatsapp", "call", "meeting", "slack", "sms", "other"]).default("other"),
  direction: z.enum(["inbound", "outbound"]).default("inbound"),
  comm_type: z.enum(["update", "feedback", "request", "approval", "complaint", "objective_change", "other"]).default("update"),
  summary: reqText("Summary", 10000),
  follow_up_required: bool().default(false),
  follow_up_date: optDate(),
});

export const ReportSchema = z.object({
  title: reqText("Title", 300),
  status: z.enum(["draft", "final"]).default("draft"),
  objective: optText(20000),
  work_completed: optText(20000),
  campaign_performance: optText(20000),
  key_metrics: optText(20000),
  tests_conducted: optText(20000),
  findings: optText(20000),
  challenges: optText(20000),
  optimization_actions: optText(20000),
  next_plan: optText(20000),
});

/** FormData -> plain object, collecting repeated keys (checkbox groups) into arrays. */
export function formToObject(fd: FormData, arrayKeys: string[] = []) {
  const out: Record<string, unknown> = {};
  for (const key of new Set(fd.keys())) {
    if (key.startsWith("$ACTION")) continue;
    out[key] = arrayKeys.includes(key) ? fd.getAll(key).map(String) : fd.get(key);
  }
  for (const k of arrayKeys) if (!(k in out)) out[k] = [];
  return out;
}
