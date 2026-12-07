export const CLIENT_STATUSES = [
  ["prospect", "Prospect"], ["onboarding", "Onboarding"], ["active", "Active"],
  ["paused", "Paused"], ["completed", "Completed"], ["churned", "Churned"],
] as const;

export const CAMPAIGN_STATUSES = [
  ["draft", "Draft"], ["active", "Active"], ["paused", "Paused"],
  ["completed", "Completed"], ["under_review", "Under review"],
] as const;

export const PLATFORMS = [
  ["meta", "Meta Ads"], ["tiktok", "TikTok Ads"], ["google", "Google Ads"],
  ["snapchat", "Snapchat Ads"], ["linkedin", "LinkedIn Ads"], ["other", "Other"],
] as const;

export const TASK_STATUSES = [
  ["pending", "Pending"], ["in_progress", "In progress"], ["completed", "Completed"], ["blocked", "Blocked"],
] as const;

export const TASK_PRIORITIES = [
  ["urgent", "Urgent"], ["high", "High"], ["medium", "Medium"], ["low", "Low"],
] as const;

export const TASK_CATEGORIES = [
  ["optimization", "Optimization"], ["reporting", "Reporting"], ["follow_up", "Follow-up"],
  ["creative", "Creative"], ["setup", "Setup"], ["client_request", "Client request"],
  ["analysis", "Analysis"], ["admin", "Admin"], ["other", "Other"],
] as const;

export const OBJECTIVE_METRICS = [
  ["leads", "Leads"], ["purchases", "Purchases"], ["revenue", "Revenue"],
  ["cpa", "Cost per acquisition"], ["cost_per_lead", "Cost per lead"], ["roas", "ROAS"],
  ["ctr", "CTR (%)"], ["conversion_rate", "Conversion rate (%)"], ["custom", "Custom (manual)"],
] as const;

export const TARGET_TYPES = [
  ["cumulative", "Reach a total (e.g. 100 leads)"],
  ["at_most", "Stay at or below (e.g. CPA ≤ 20)"],
  ["at_least", "Stay at or above (e.g. ROAS ≥ 3)"],
] as const;

export const CHANGE_TYPES = [
  ["budget", "Budget"], ["audience", "Audience"], ["creative", "Creative"], ["offer", "Offer"],
  ["landing_page", "Landing page"], ["bidding", "Bidding"], ["structure", "Campaign structure"],
  ["tracking", "Tracking"], ["pause", "Pause"], ["launch", "Launch"], ["test", "Test"], ["other", "Other"],
] as const;

export const DECISION_OUTCOMES = [
  ["pending", "Pending review"], ["positive", "Positive"], ["negative", "Negative"],
  ["neutral", "Neutral"], ["inconclusive", "Inconclusive"],
] as const;

export const REC_STATUSES = [
  ["proposed", "Proposed"], ["accepted", "Accepted"], ["implemented", "Implemented"],
  ["rejected", "Rejected"], ["dismissed", "Dismissed"],
] as const;

export const COMM_CHANNELS = [
  ["email", "Email"], ["whatsapp", "WhatsApp"], ["call", "Call"], ["meeting", "Meeting"],
  ["slack", "Slack"], ["sms", "SMS"], ["other", "Other"],
] as const;

export const COMM_TYPES = [
  ["update", "Update"], ["feedback", "Feedback"], ["request", "Request"], ["approval", "Approval"],
  ["complaint", "Complaint"], ["objective_change", "Objective change"], ["other", "Other"],
] as const;

export const DATA_SOURCES = [
  ["platform_reported", "Platform-reported"],
  ["manual", "Manually entered"],
  ["screenshot_extracted", "Extracted from screenshot"],
] as const;

export function labelOf(list: readonly (readonly [string, string])[], value: string | null | undefined) {
  if (!value) return "—";
  return list.find(([v]) => v === value)?.[1] ?? value;
}
