"use client";
import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { aggregateLogs, formatMetric, METRIC_META } from "@/lib/metrics";
import type { MetricKey, PerformanceLog } from "@/lib/types";

const CHOICES: MetricKey[] = ["spend", "leads", "purchases", "revenue", "cpa", "cost_per_lead", "roas", "ctr", "cpc", "cpm", "conversion_rate"];

/**
 * Daily trend of one metric (single series, one axis). Ratios for each day are
 * recalculated from that day's summed inputs. Days with no value are gaps.
 */
export function TrendChart({ logs, currency = "USD", initial = "spend", height = 260 }: { logs: PerformanceLog[]; currency?: string; initial?: MetricKey; height?: number }) {
  const [metric, setMetric] = useState<MetricKey>(initial);
  const data = useMemo(() => {
    const byDay = new Map<string, PerformanceLog[]>();
    // Only single-day logs can be plotted per day; multi-day logs are summarised elsewhere.
    for (const l of logs) if (l.period_start === l.period_end) byDay.set(l.period_start, [...(byDay.get(l.period_start) ?? []), l]);
    return [...byDay.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, ls]) => ({ day, value: aggregateLogs(ls)[metric].value }));
  }, [logs, metric]);
  const multiDay = logs.filter((l) => l.period_start !== l.period_end).length;
  const hasValues = data.some((d) => d.value !== null);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          Metric
          <select value={metric} onChange={(e) => setMetric(e.target.value as MetricKey)} className="h-8 rounded-md border border-border bg-white px-2 text-sm text-foreground">
            {CHOICES.map((k) => <option key={k} value={k}>{METRIC_META[k].label}</option>)}
          </select>
        </label>
        {multiDay > 0 && <span className="text-xs text-muted-foreground">{multiDay} multi-day log{multiDay > 1 ? "s" : ""} not plotted by day</span>}
      </div>
      {!hasValues ? (
        <div className="flex items-center justify-center rounded-lg border border-dashed border-border text-sm text-muted-foreground" style={{ height }}>
          No daily {METRIC_META[metric].label.toLowerCase()} data logged yet.
        </div>
      ) : (
        <div style={{ height }} role="img" aria-label={`${METRIC_META[metric].label} by day`}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="#E4E8F0" strokeDasharray="0" vertical={false} />
              <XAxis dataKey="day" tickFormatter={(d: string) => d.slice(5)} tick={{ fontSize: 11, fill: "#687386" }} axisLine={{ stroke: "#E4E8F0" }} tickLine={false} minTickGap={16} />
              <YAxis tick={{ fontSize: 11, fill: "#687386" }} axisLine={false} tickLine={false} width={56} tickFormatter={(v: number) => formatMetric(metric, v, currency)} />
              <Tooltip
                cursor={{ stroke: "#6EA0FF", strokeWidth: 1 }}
                contentStyle={{ borderRadius: 8, border: "1px solid #E4E8F0", fontSize: 12, color: "#172033" }}
                formatter={(v) => [formatMetric(metric, typeof v === "number" ? v : null, currency), METRIC_META[metric].label]}
              />
              <Line type="monotone" dataKey="value" stroke="#3563F5" strokeWidth={2} dot={{ r: 3, fill: "#3563F5", stroke: "#fff", strokeWidth: 2 }} activeDot={{ r: 5 }} connectNulls={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

/** Horizontal single-series bar chart for comparing entities on one metric. */
export function CompareBars({ rows, metric, currency = "USD" }: { rows: { name: string; value: number | null }[]; metric: MetricKey; currency?: string }) {
  const valid = rows.filter((r) => r.value !== null) as { name: string; value: number }[];
  const max = Math.max(...valid.map((r) => r.value), 0);
  if (valid.length === 0) return <p className="text-sm text-muted-foreground">Not enough data to compare {METRIC_META[metric].label}.</p>;
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => (
        <li key={r.name} className="grid grid-cols-[minmax(0,140px)_1fr_auto] items-center gap-3 text-sm" title={`${r.name}: ${formatMetric(metric, r.value, currency)}`}>
          <span className="truncate text-foreground">{r.name}</span>
          <div className="h-2.5 rounded-r bg-muted">
            {r.value !== null && <div className="h-full rounded-r bg-brand" style={{ width: `${max > 0 ? Math.max((r.value / max) * 100, 1) : 0}%` }} />}
          </div>
          <span className="w-20 text-right tabular-nums text-foreground">{formatMetric(metric, r.value, currency)}</span>
        </li>
      ))}
    </ul>
  );
}
