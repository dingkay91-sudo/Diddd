import { describe, expect, it } from "vitest";
import { keyMetricsMarkdown, previousPeriod } from "@/lib/reports";
import { METRIC_KEYS, type PerformanceLog } from "@/lib/types";

function log(day: string, campaign: string, p: Partial<PerformanceLog>): PerformanceLog {
  const base = Object.fromEntries(METRIC_KEYS.map((k) => [k, null]));
  return { id: day + campaign, client_id: "c", campaign_id: campaign, period_start: day, period_end: day, data_source: "manual", ...base, ...p } as PerformanceLog;
}

describe("reports", () => {
  it("computes the previous equal-length period", () => {
    expect(previousPeriod("2026-12-07", "2026-12-13")).toEqual({ from: "2026-11-30", to: "2026-12-06" });
  });
  it("says so when there is no data", () => {
    expect(keyMetricsMarkdown([], [], "2026-12-07", "2026-12-13", "USD")).toMatch(/No performance data/);
  });
  it("builds a table from logged values only", () => {
    const md = keyMetricsMarkdown(
      [log("2026-12-08", "a", { spend: 100, purchases: 4 }), log("2026-12-01", "a", { spend: 100, purchases: 2 })],
      [{ id: "a", name: "Camp A" }],
      "2026-12-07", "2026-12-13", "USD",
    );
    expect(md).toContain("| Cost per acquisition | $25.00 | $50.00 | -50.0% |");
    expect(md).not.toContain("Revenue");
  });
});
