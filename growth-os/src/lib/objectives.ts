import { aggregateLogs, daysBetween, logsInRange } from "./metrics";
import { num, type ClientObjective, type MetricKey, type PerformanceLog } from "./types";

export type ObjectiveStatus = "achieved" | "on_track" | "at_risk" | "behind" | "missed" | "no_data";

export interface ObjectiveProgress {
  status: ObjectiveStatus;
  actual: number | null;
  target: number;
  /** 0..1+ for cumulative goals; null for ratio goals. */
  progress: number | null;
  /** Share of the period elapsed (0..1), null if no period set. */
  elapsed: number | null;
  explanation: string;
  source: "ad_metrics" | "manual";
}

export const STATUS_LABEL: Record<ObjectiveStatus, string> = {
  achieved: "Goal achieved",
  on_track: "On track",
  at_risk: "At risk",
  behind: "Behind target",
  missed: "Missed",
  no_data: "Needs data",
};

const METRIC_TO_KEY: Partial<Record<ClientObjective["metric"], MetricKey>> = {
  leads: "leads", purchases: "purchases", revenue: "revenue", cpa: "cpa",
  cost_per_lead: "cost_per_lead", roas: "roas", ctr: "ctr", conversion_rate: "conversion_rate",
};

/** Tolerance before a ratio goal moves from "at risk" to "behind". */
const RATIO_TOLERANCE = 0.15;

export function evaluateObjective(
  obj: Pick<ClientObjective, "metric" | "target_type" | "target_value" | "period_start" | "period_end" | "actual_source" | "manual_actual">,
  logs: PerformanceLog[],
  today: string,
): ObjectiveProgress {
  const target = num(obj.target_value) ?? 0;
  const source = obj.actual_source;
  let elapsed: number | null = null;
  if (obj.period_start && obj.period_end) {
    const total = daysBetween(obj.period_start, obj.period_end) + 1;
    const done = Math.min(Math.max(daysBetween(obj.period_start, today) + 1, 0), total);
    elapsed = total > 0 ? done / total : null;
  }
  const periodOver = obj.period_end ? today > obj.period_end : false;

  let actual: number | null = null;
  if (source === "manual" || obj.metric === "custom") {
    actual = num(obj.manual_actual);
  } else {
    const key = METRIC_TO_KEY[obj.metric];
    const scoped = logsInRange(logs, {
      from: obj.period_start ?? "0000-01-01",
      to: obj.period_end ?? "9999-12-31",
    });
    if (key && scoped.length > 0) actual = aggregateLogs(scoped)[key].value;
  }

  const base = { actual, target, elapsed, source: source === "manual" || obj.metric === "custom" ? "manual" as const : "ad_metrics" as const };

  if (actual === null) {
    return {
      ...base,
      status: "no_data",
      progress: null,
      explanation:
        base.source === "manual"
          ? "No result recorded yet — update the actual value."
          : "No performance data logged for this period — add a performance update.",
    };
  }

  if (obj.target_type === "cumulative") {
    const progress = target > 0 ? actual / target : null;
    if (progress !== null && progress >= 1) {
      return { ...base, status: "achieved", progress, explanation: `${fmt(actual)} of ${fmt(target)} reached.` };
    }
    if (periodOver) {
      return { ...base, status: "missed", progress, explanation: `Period ended at ${fmt(actual)} of ${fmt(target)}.` };
    }
    if (elapsed === null || progress === null) {
      return { ...base, status: "on_track", progress, explanation: `${fmt(actual)} of ${fmt(target)} so far. Set a period to measure pacing.` };
    }
    const pace = elapsed > 0 ? progress / elapsed : 1;
    const status: ObjectiveStatus = pace >= 0.9 ? "on_track" : pace >= 0.7 ? "at_risk" : "behind";
    return {
      ...base,
      status,
      progress,
      explanation: `${fmt(actual)} of ${fmt(target)} (${Math.round(progress * 100)}%) with ${Math.round(elapsed * 100)}% of the period elapsed.`,
    };
  }

  // Ratio / threshold goals
  const meets = obj.target_type === "at_most" ? actual <= target : actual >= target;
  const gap = target === 0 ? 0 : obj.target_type === "at_most" ? (actual - target) / target : (target - actual) / target;
  let status: ObjectiveStatus;
  if (meets) status = periodOver ? "achieved" : "on_track";
  else if (periodOver) status = "missed";
  else status = gap <= RATIO_TOLERANCE ? "at_risk" : "behind";
  const cmp = obj.target_type === "at_most" ? "≤" : "≥";
  return {
    ...base,
    status,
    progress: null,
    explanation: `Current ${fmt(actual)} vs target ${cmp} ${fmt(target)}${meets ? "" : ` (${Math.round(gap * 100)}% off)`}.`,
  };
}

function fmt(n: number) {
  return Number.isInteger(n) ? n.toLocaleString("en-US") : n.toLocaleString("en-US", { maximumFractionDigits: 2 });
}
