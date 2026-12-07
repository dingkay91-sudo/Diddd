import { describe, expect, it } from "vitest";
import { evaluateObjective } from "@/lib/objectives";
import { METRIC_KEYS, type PerformanceLog } from "@/lib/types";

function log(day: string, p: Partial<PerformanceLog>): PerformanceLog {
  const base = Object.fromEntries(METRIC_KEYS.map((k) => [k, null]));
  return { id: day, client_id: "c", campaign_id: "k", period_start: day, period_end: day, creative_label: null,
    data_source: "manual", screenshot_path: null, notes: null, created_at: "", ...base, ...p } as PerformanceLog;
}

const period = { period_start: "2026-12-01", period_end: "2026-12-10" };

describe("evaluateObjective", () => {
  it("reports no_data instead of guessing", () => {
    const r = evaluateObjective({ metric: "leads", target_type: "cumulative", target_value: 100, actual_source: "ad_metrics", manual_actual: null, ...period }, [], "2026-12-05");
    expect(r.status).toBe("no_data");
  });

  it("paces cumulative goals against elapsed time", () => {
    const logs = [log("2026-12-01", { leads: 20 }), log("2026-12-02", { leads: 25 })];
    // 50% elapsed, 45% done -> pace 0.9 -> on track
    expect(evaluateObjective({ metric: "leads", target_type: "cumulative", target_value: 100, actual_source: "ad_metrics", manual_actual: null, ...period }, logs, "2026-12-05").status).toBe("on_track");
    // 80% elapsed, 45% done -> behind
    expect(evaluateObjective({ metric: "leads", target_type: "cumulative", target_value: 100, actual_source: "ad_metrics", manual_actual: null, ...period }, logs, "2026-12-08").status).toBe("behind");
  });

  it("marks achieved and missed", () => {
    const logs = [log("2026-12-01", { purchases: 120 })];
    expect(evaluateObjective({ metric: "purchases", target_type: "cumulative", target_value: 100, actual_source: "ad_metrics", manual_actual: null, ...period }, logs, "2026-12-03").status).toBe("achieved");
    expect(evaluateObjective({ metric: "purchases", target_type: "cumulative", target_value: 200, actual_source: "ad_metrics", manual_actual: null, ...period }, logs, "2026-12-20").status).toBe("missed");
  });

  it("evaluates at_most CPA goals with tolerance", () => {
    const logs = [log("2026-12-01", { spend: 220, purchases: 10 })]; // CPA 22
    const base = { metric: "cpa" as const, target_type: "at_most" as const, actual_source: "ad_metrics" as const, manual_actual: null, ...period };
    expect(evaluateObjective({ ...base, target_value: 25 }, logs, "2026-12-03").status).toBe("on_track");
    expect(evaluateObjective({ ...base, target_value: 20 }, logs, "2026-12-03").status).toBe("at_risk");
    expect(evaluateObjective({ ...base, target_value: 15 }, logs, "2026-12-03").status).toBe("behind");
  });

  it("uses manually recorded business results when chosen", () => {
    const r = evaluateObjective({ metric: "custom", target_type: "cumulative", target_value: 50, actual_source: "manual", manual_actual: 10, ...period }, [], "2026-12-02");
    expect(r.source).toBe("manual");
    expect(r.actual).toBe(10);
  });
});
