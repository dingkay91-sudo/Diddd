import { describe, expect, it } from "vitest";
import { buildAlerts, type InsightInput } from "@/lib/insights";
import { METRIC_KEYS, type Campaign, type Client, type PerformanceLog } from "@/lib/types";

const client = { id: "c1", client_name: "Acme", status: "active", archived_at: null, next_follow_up: null, contract_end: null } as unknown as Client;
const campaign = { id: "k1", client_id: "c1", name: "Prospecting", status: "active", end_date: null } as unknown as Campaign;
function log(day: string, p: Partial<PerformanceLog>): PerformanceLog {
  const base = Object.fromEntries(METRIC_KEYS.map((k) => [k, null]));
  return { id: day, client_id: "c1", campaign_id: "k1", period_start: day, period_end: day, data_source: "manual", ...base, ...p } as PerformanceLog;
}
const empty: InsightInput = { today: "2026-12-14", clients: [client], campaigns: [campaign], logs: [], objectives: [], tasks: [], followUps: [], decisions: [] };

describe("buildAlerts", () => {
  it("flags active campaigns with no data", () => {
    const a = buildAlerts(empty);
    expect(a.some((x) => x.title.includes("No performance data"))).toBe(true);
  });

  it("flags spend with zero conversions as critical", () => {
    const a = buildAlerts({ ...empty, logs: [log("2026-12-13", { spend: 150, purchases: 0 })] });
    expect(a[0].severity).toBe("critical");
  });

  it("does not flag zero conversions when conversions were never entered", () => {
    const a = buildAlerts({ ...empty, logs: [log("2026-12-13", { spend: 150 })] });
    expect(a.some((x) => x.title.includes("zero conversions"))).toBe(false);
  });

  it("flags CPA worsening week over week", () => {
    const logs = [log("2026-12-12", { spend: 300, purchases: 10 }), log("2026-12-05", { spend: 200, purchases: 10 })];
    const a = buildAlerts({ ...empty, logs });
    expect(a.some((x) => x.title.includes("CPA up 50%"))).toBe(true);
  });

  it("flags stale data", () => {
    const a = buildAlerts({ ...empty, logs: [log("2026-12-05", { spend: 10, leads: 1 })] });
    expect(a.some((x) => x.title.includes("data is 9 days old"))).toBe(true);
  });

  it("ignores archived clients", () => {
    const a = buildAlerts({ ...empty, clients: [{ ...client, archived_at: "2026-01-01" }] });
    expect(a).toHaveLength(0);
  });
});
