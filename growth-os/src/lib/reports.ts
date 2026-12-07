import { aggregateLogs, compareMetric, daysBetween, addDays, formatMetric, logsInRange, METRIC_META, type MetricSet } from "./metrics";
import type { Campaign, MetricKey, PerformanceLog } from "./types";

const ROWS: MetricKey[] = ["spend", "impressions", "link_clicks", "ctr", "cpc", "leads", "cost_per_lead", "purchases", "cpa", "revenue", "roas", "conversion_rate"];

/** The previous period of equal length, immediately before the given one. */
export function previousPeriod(from: string, to: string) {
  const len = daysBetween(from, to) + 1;
  return { from: addDays(from, -len), to: addDays(from, -1) };
}

/**
 * Deterministic key-metrics table (markdown) so report numbers always come
 * straight from logged data, never from the language model.
 */
export function keyMetricsMarkdown(logs: PerformanceLog[], campaigns: Pick<Campaign, "id" | "name">[], from: string, to: string, currency: string) {
  const cur = logsInRange(logs, { from, to });
  if (cur.length === 0) return `_No performance data has been logged for ${from} – ${to}._`;
  const p = previousPeriod(from, to);
  const prev = logsInRange(logs, p);
  const A = aggregateLogs(cur);
  const B = prev.length ? aggregateLogs(prev) : null;
  const fmt = (set: MetricSet | null, k: MetricKey) => (set && set[k].value !== null ? formatMetric(k, set[k].value, currency) + (set[k].partial ? "*" : "") : "—");
  const lines = [
    `| Metric | This period | Previous period | Change |`,
    `|---|---:|---:|---:|`,
    ...ROWS.filter((k) => A[k].value !== null || B?.[k].value != null).map((k) => {
      const ch = compareMetric(k, A[k].value, B?.[k].value ?? null);
      return `| ${METRIC_META[k].label} | ${fmt(A, k)} | ${fmt(B, k)} | ${ch.pct === null ? "—" : `${ch.pct > 0 ? "+" : ""}${(ch.pct * 100).toFixed(1)}%`} |`;
    }),
  ];
  const byCamp = campaigns
    .map((c) => ({ c, ls: cur.filter((l) => l.campaign_id === c.id) }))
    .filter((x) => x.ls.length);
  if (byCamp.length > 1) {
    lines.push("", "| Campaign | Spend | Leads | Purchases | CPA | ROAS |", "|---|---:|---:|---:|---:|---:|");
    for (const { c, ls } of byCamp) {
      const s = aggregateLogs(ls);
      lines.push(`| ${c.name.replace(/\|/g, "/")} | ${fmt(s, "spend")} | ${fmt(s, "leads")} | ${fmt(s, "purchases")} | ${fmt(s, "cpa")} | ${fmt(s, "roas")} |`);
    }
  }
  lines.push("", `_Previous period: ${p.from} – ${p.to}. Ratios are calculated from logged totals.${ROWS.some((k) => A[k].partial || B?.[k].partial) ? " * = some days missing this metric." : ""}_`);
  return lines.join("\n");
}
