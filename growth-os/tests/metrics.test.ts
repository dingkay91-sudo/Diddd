import { describe, expect, it } from "vitest";
import { aggregateLogs, compareMetric, computeLogMetrics, logsInRange, presetRanges } from "@/lib/metrics";
import { METRIC_KEYS, type PerformanceLog } from "@/lib/types";

function log(p: Partial<PerformanceLog>): PerformanceLog {
  const base = Object.fromEntries(METRIC_KEYS.map((k) => [k, null])) as Record<string, null>;
  return {
    id: "x", client_id: "c", campaign_id: "k", period_start: "2026-12-01", period_end: "2026-12-01",
    creative_label: null, data_source: "manual", screenshot_path: null, notes: null, created_at: "",
    ...base, ...p,
  } as PerformanceLog;
}

describe("computeLogMetrics", () => {
  it("calculates derived metrics only when inputs exist", () => {
    const m = computeLogMetrics(log({ spend: 100, impressions: 10000, link_clicks: 200, purchases: 4, revenue: 400 }));
    expect(m.cpm).toEqual({ value: 10, origin: "calculated" });
    expect(m.ctr.value).toBeCloseTo(2);
    expect(m.cpc.value).toBeCloseTo(0.5);
    expect(m.cpa.value).toBeCloseTo(25);
    expect(m.roas.value).toBeCloseTo(4);
    expect(m.conversion_rate.value).toBeCloseTo(2);
    expect(m.cost_per_lead).toEqual({ value: null, origin: null }); // no leads entered
    expect(m.frequency).toEqual({ value: null, origin: null }); // no reach entered
  });

  it("prefers entered values over calculated", () => {
    const m = computeLogMetrics(log({ spend: 100, impressions: 10000, cpm: 11.5 }));
    expect(m.cpm).toEqual({ value: 11.5, origin: "entered" });
  });

  it("never divides by zero", () => {
    const m = computeLogMetrics(log({ spend: 50, purchases: 0, leads: 0, link_clicks: 0 }));
    expect(m.cpa.value).toBeNull();
    expect(m.cpc.value).toBeNull();
    expect(m.cost_per_lead.value).toBeNull();
  });

  it("parses numeric strings from PostgREST", () => {
    const m = computeLogMetrics(log({ spend: "120.50" as unknown as number, purchases: 3 }));
    expect(m.cpa.value).toBeCloseTo(40.1667, 3);
  });
});

describe("aggregateLogs", () => {
  it("sums inputs and recalculates ratios instead of averaging", () => {
    const agg = aggregateLogs([
      log({ spend: 100, purchases: 10, cpa: 10 }),
      log({ spend: 300, purchases: 10, cpa: 30 }),
    ]);
    expect(agg.spend.value).toBe(400);
    expect(agg.cpa.value).toBe(20); // not the average of 10 and 30
    expect(agg.cpa.origin).toBe("calculated");
  });

  it("flags partial coverage and hides non-additive reach", () => {
    const agg = aggregateLogs([log({ spend: 100, leads: 5, reach: 1000 }), log({ spend: 100, reach: 900 })]);
    expect(agg.leads.partial).toBe(true);
    expect(agg.leads.coverage).toBe(1);
    expect(agg.cost_per_lead.partial).toBe(true);
    expect(agg.reach.value).toBeNull();
  });

  it("returns nulls, not zeros, when nothing was logged", () => {
    const agg = aggregateLogs([log({}), log({})]);
    expect(agg.spend.value).toBeNull();
    expect(agg.roas.value).toBeNull();
  });
});

describe("compareMetric", () => {
  it("treats lower CPA as better", () => {
    expect(compareMetric("cpa", 20, 25).direction).toBe("better");
    expect(compareMetric("roas", 2, 3).direction).toBe("worse");
  });
  it("is not comparable when a side is missing or previous is zero", () => {
    expect(compareMetric("leads", 5, null).pct).toBeNull();
    expect(compareMetric("leads", 5, 0).pct).toBeNull();
  });
});

describe("date ranges", () => {
  it("builds week-over-week using the same weekdays", () => {
    // 2026-12-09 is a Wednesday
    const [cur, prev] = presetRanges("week", "2026-12-09");
    expect(cur).toMatchObject({ from: "2026-12-07", to: "2026-12-09" });
    expect(prev).toMatchObject({ from: "2026-11-30", to: "2026-12-02" });
  });
  it("filters logs fully inside a range", () => {
    const logs = [
      { period_start: "2026-12-01", period_end: "2026-12-01" },
      { period_start: "2026-11-30", period_end: "2026-12-02" },
    ];
    expect(logsInRange(logs, { from: "2026-12-01", to: "2026-12-07" })).toHaveLength(1);
  });
});
