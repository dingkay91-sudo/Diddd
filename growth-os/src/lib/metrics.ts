import { METRIC_KEYS, num, type DataSource, type MetricKey, type PerformanceLog } from "./types";

/**
 * Metric rules
 * - "entered": the value was typed in / confirmed by you (platform-reported,
 *   manual or extracted from a screenshot — see the log's data_source).
 * - "calculated": derived here from entered inputs. Never stored.
 * - null: not enough data. We never fill gaps with guesses.
 */
export type MetricOrigin = "entered" | "calculated";
export interface MetricValue {
  value: number | null;
  origin: MetricOrigin | null;
  /** For aggregates: some logs in the range lacked this input. */
  partial?: boolean;
  /** For aggregates: number of logs that contributed a value. */
  coverage?: number;
}
export type MetricSet = Record<MetricKey, MetricValue>;

export const ADDITIVE: MetricKey[] = [
  "spend", "impressions", "link_clicks", "landing_page_views", "leads",
  "add_to_carts", "initiate_checkouts", "purchases", "revenue",
];
export const DERIVED: MetricKey[] = ["cpm", "ctr", "cpc", "cost_per_lead", "cpa", "roas", "conversion_rate", "frequency"];

export const METRIC_META: Record<MetricKey, { label: string; format: "currency" | "int" | "pct" | "ratio" | "decimal"; lowerIsBetter?: boolean; formula?: string }> = {
  spend: { label: "Amount spent", format: "currency" },
  impressions: { label: "Impressions", format: "int" },
  reach: { label: "Reach", format: "int" },
  frequency: { label: "Frequency", format: "decimal", formula: "Impressions ÷ reach" },
  cpm: { label: "CPM", format: "currency", lowerIsBetter: true, formula: "Spend ÷ impressions × 1,000" },
  link_clicks: { label: "Link clicks", format: "int" },
  ctr: { label: "CTR", format: "pct", formula: "Link clicks ÷ impressions × 100" },
  cpc: { label: "CPC", format: "currency", lowerIsBetter: true, formula: "Spend ÷ link clicks" },
  landing_page_views: { label: "Landing page views", format: "int" },
  leads: { label: "Leads", format: "int" },
  cost_per_lead: { label: "Cost per lead", format: "currency", lowerIsBetter: true, formula: "Spend ÷ leads" },
  add_to_carts: { label: "Add to carts", format: "int" },
  initiate_checkouts: { label: "Initiate checkouts", format: "int" },
  purchases: { label: "Purchases", format: "int" },
  revenue: { label: "Revenue", format: "currency" },
  cpa: { label: "Cost per acquisition", format: "currency", lowerIsBetter: true, formula: "Spend ÷ purchases" },
  roas: { label: "ROAS", format: "ratio", formula: "Revenue ÷ spend" },
  conversion_rate: { label: "Conversion rate", format: "pct", formula: "Purchases ÷ link clicks × 100 (leads ÷ link clicks when there are no purchases)" },
};

function div(a: number | null, b: number | null, mult = 1): number | null {
  if (a === null || b === null || b === 0) return null;
  return (a / b) * mult;
}

/** Compute derived metrics from a set of base inputs. */
export function deriveFromInputs(i: Partial<Record<MetricKey, number | null>>): Partial<Record<MetricKey, number | null>> {
  const g = (k: MetricKey) => (i[k] ?? null) as number | null;
  const conversions = g("purchases") !== null && g("purchases")! > 0 ? g("purchases") : g("leads");
  return {
    cpm: div(g("spend"), g("impressions"), 1000),
    ctr: div(g("link_clicks"), g("impressions"), 100),
    cpc: div(g("spend"), g("link_clicks")),
    cost_per_lead: div(g("spend"), g("leads")),
    cpa: div(g("spend"), g("purchases")),
    roas: div(g("revenue"), g("spend")),
    conversion_rate: div(conversions, g("link_clicks"), 100),
    frequency: div(g("impressions"), g("reach")),
  };
}

/** Metrics for a single log: entered values win; gaps are calculated where possible. */
export function computeLogMetrics(log: Pick<PerformanceLog, MetricKey>): MetricSet {
  const entered: Partial<Record<MetricKey, number | null>> = {};
  for (const k of METRIC_KEYS) entered[k] = num(log[k]);
  const derived = deriveFromInputs(entered);
  const out = {} as MetricSet;
  for (const k of METRIC_KEYS) {
    if (entered[k] !== null) out[k] = { value: entered[k]!, origin: "entered" };
    else if (derived[k] !== undefined && derived[k] !== null) out[k] = { value: derived[k]!, origin: "calculated" };
    else out[k] = { value: null, origin: null };
  }
  return out;
}

/**
 * Aggregate many logs. Additive inputs are summed; ratios are always
 * recalculated from the sums (averaging reported ratios is misleading).
 * Reach is not additive across periods, so it is only shown for a single log.
 */
export function aggregateLogs(logs: Pick<PerformanceLog, MetricKey>[]): MetricSet {
  if (logs.length === 1) return computeLogMetrics(logs[0]);
  const out = {} as MetricSet;
  const sums: Partial<Record<MetricKey, number | null>> = {};
  for (const k of ADDITIVE) {
    let total = 0;
    let count = 0;
    for (const l of logs) {
      const v = num(l[k]);
      if (v !== null) {
        total += v;
        count++;
      }
    }
    sums[k] = count > 0 ? total : null;
    out[k] = {
      value: sums[k] ?? null,
      origin: count > 0 ? "entered" : null,
      partial: count > 0 && count < logs.length,
      coverage: count,
    };
  }
  out.reach = { value: null, origin: null };
  const derived = deriveFromInputs({ ...sums, reach: null });
  for (const k of DERIVED) {
    const v = derived[k] ?? null;
    out[k] = { value: v, origin: v === null ? null : "calculated" };
  }
  // Ratio partial if any of its inputs were partial
  const inputsOf: Partial<Record<MetricKey, MetricKey[]>> = {
    cpm: ["spend", "impressions"], ctr: ["link_clicks", "impressions"], cpc: ["spend", "link_clicks"],
    cost_per_lead: ["spend", "leads"], cpa: ["spend", "purchases"], roas: ["revenue", "spend"],
    conversion_rate: ["purchases", "leads", "link_clicks"],
  };
  for (const [k, ins] of Object.entries(inputsOf) as [MetricKey, MetricKey[]][]) {
    if (out[k].value !== null) out[k].partial = ins.some((i) => out[i]?.partial);
  }
  return out;
}

export interface Change {
  current: number | null;
  previous: number | null;
  /** Fractional change, e.g. 0.12 = +12%. Null when not comparable. */
  pct: number | null;
  /** Whether the movement is good, given whether lower is better. */
  direction: "better" | "worse" | "flat" | null;
}

export function compareMetric(key: MetricKey, current: number | null, previous: number | null): Change {
  if (current === null || previous === null) return { current, previous, pct: null, direction: null };
  if (previous === 0) {
    return { current, previous, pct: null, direction: current === 0 ? "flat" : null };
  }
  const pct = (current - previous) / Math.abs(previous);
  if (Math.abs(pct) < 0.005) return { current, previous, pct, direction: "flat" };
  const up = pct > 0;
  const lower = METRIC_META[key].lowerIsBetter;
  // Spend going up is neither good nor bad on its own.
  if (key === "spend" || key === "impressions" || key === "reach" || key === "frequency") {
    return { current, previous, pct, direction: "flat" };
  }
  return { current, previous, pct, direction: up !== Boolean(lower) ? "better" : "worse" };
}

// ---------------------------------------------------------------------------
// Date ranges
// ---------------------------------------------------------------------------
export function toISODate(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
export function parseISODate(s: string) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
export function addDays(s: string, n: number) {
  const d = parseISODate(s);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}
export function daysBetween(a: string, b: string) {
  return Math.round((parseISODate(b).getTime() - parseISODate(a).getTime()) / 86400000);
}

export type ComparePreset = "day" | "week" | "month" | "last7" | "last30";
export interface Range { from: string; to: string; label: string }

/** Returns [current, previous] ranges for a preset, relative to `today`. */
export function presetRanges(preset: ComparePreset, today: string): [Range, Range] {
  switch (preset) {
    case "day":
      return [
        { from: today, to: today, label: "Today" },
        { from: addDays(today, -1), to: addDays(today, -1), label: "Yesterday" },
      ];
    case "week": {
      const dow = (parseISODate(today).getDay() + 6) % 7; // Monday = 0
      const monday = addDays(today, -dow);
      return [
        { from: monday, to: today, label: "This week" },
        { from: addDays(monday, -7), to: addDays(monday, -7 + dow), label: "Last week (same days)" },
      ];
    }
    case "month": {
      const d = parseISODate(today);
      const first = toISODate(new Date(d.getFullYear(), d.getMonth(), 1));
      const prevFirst = toISODate(new Date(d.getFullYear(), d.getMonth() - 1, 1));
      const prevLast = toISODate(new Date(d.getFullYear(), d.getMonth(), 0));
      const sameDay = toISODate(new Date(d.getFullYear(), d.getMonth() - 1, Math.min(d.getDate(), parseISODate(prevLast).getDate())));
      return [
        { from: first, to: today, label: "This month" },
        { from: prevFirst, to: sameDay < prevLast ? sameDay : prevLast, label: "Last month (same days)" },
      ];
    }
    case "last7":
      return [
        { from: addDays(today, -6), to: today, label: "Last 7 days" },
        { from: addDays(today, -13), to: addDays(today, -7), label: "Previous 7 days" },
      ];
    case "last30":
      return [
        { from: addDays(today, -29), to: today, label: "Last 30 days" },
        { from: addDays(today, -59), to: addDays(today, -30), label: "Previous 30 days" },
      ];
  }
}

/** Logs whose whole period falls inside the range. */
export function logsInRange<T extends { period_start: string; period_end: string }>(logs: T[], r: { from: string; to: string }) {
  return logs.filter((l) => l.period_start >= r.from && l.period_end <= r.to);
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------
export function formatMetric(key: MetricKey, v: number | null, currency = "USD") {
  if (v === null) return "—";
  const f = METRIC_META[key].format;
  return formatValue(f, v, currency);
}

export function formatValue(f: "currency" | "int" | "pct" | "ratio" | "decimal", v: number | null, currency = "USD") {
  if (v === null || v === undefined) return "—";
  switch (f) {
    case "currency":
      return formatMoney(v, currency);
    case "int":
      return Math.round(v).toLocaleString("en-US");
    case "pct":
      return `${v.toFixed(2)}%`;
    case "ratio":
      return `${v.toFixed(2)}x`;
    case "decimal":
      return v.toFixed(2);
  }
}

export function formatMoney(v: number | null, currency = "USD") {
  if (v === null) return "—";
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: v < 100 ? 2 : 0 }).format(v);
  } catch {
    return `${currency} ${v.toFixed(2)}`;
  }
}

export function sourceLabel(s: DataSource) {
  return s === "platform_reported" ? "Platform-reported" : s === "screenshot_extracted" ? "From screenshot" : "Manual entry";
}
