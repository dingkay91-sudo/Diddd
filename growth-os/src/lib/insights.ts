import { addDays, aggregateLogs, daysBetween, logsInRange } from "./metrics";
import { evaluateObjective, STATUS_LABEL } from "./objectives";
import type { Campaign, Client, ClientCommunication, ClientObjective, OptimizationDecision, PerformanceLog, Task } from "./types";

export type Severity = "critical" | "high" | "medium" | "low";
export interface Alert {
  severity: Severity;
  kind: "campaign" | "client" | "objective" | "task" | "follow_up" | "journal" | "data";
  clientId: string | null;
  clientName: string | null;
  campaignId?: string;
  title: string;
  detail: string;
  href: string;
}

export const SEVERITY_ORDER: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3 };

/** Relative worsening needed before a week-over-week move is flagged. */
const WORSEN_THRESHOLD = 0.25;
const STALE_DAYS = 3;

export interface InsightInput {
  today: string;
  clients: Client[];
  campaigns: Campaign[];
  logs: PerformanceLog[];
  objectives: ClientObjective[];
  tasks: Task[];
  followUps: ClientCommunication[];
  decisions: OptimizationDecision[];
}

export function buildAlerts(input: InsightInput): Alert[] {
  const { today, clients, campaigns, logs, objectives, tasks, followUps, decisions } = input;
  const clientById = new Map(clients.map((c) => [c.id, c]));
  const activeClientIds = new Set(clients.filter((c) => !c.archived_at).map((c) => c.id));
  const alerts: Alert[] = [];
  const name = (id: string | null) => (id ? clientById.get(id)?.client_name ?? null : null);

  // ---- Campaigns -----------------------------------------------------------
  for (const c of campaigns) {
    if (!activeClientIds.has(c.client_id)) continue;
    const href = `/campaigns/${c.id}`;
    const base = { kind: "campaign" as const, clientId: c.client_id, clientName: name(c.client_id), campaignId: c.id, href };
    if (c.status === "under_review") {
      alerts.push({ ...base, severity: "medium", title: `${c.name} is under review`, detail: "Decide whether to resume, change or stop this campaign." });
    }
    if (c.status !== "active") continue;

    if (c.end_date && c.end_date < today) {
      alerts.push({ ...base, severity: "medium", title: `${c.name} is past its end date`, detail: `Scheduled end was ${c.end_date} but it is still marked active.` });
    }

    const cLogs = logs.filter((l) => l.campaign_id === c.id);
    const latest = cLogs.reduce<string | null>((m, l) => (!m || l.period_end > m ? l.period_end : m), null);
    if (!latest) {
      alerts.push({ ...base, kind: "data", severity: "high", title: `No performance data for ${c.name}`, detail: "This active campaign has never had metrics logged — add a performance update." });
      continue;
    }
    const age = daysBetween(latest, today);
    if (age > STALE_DAYS) {
      alerts.push({ ...base, kind: "data", severity: age > 7 ? "high" : "medium", title: `${c.name}: data is ${age} days old`, detail: `Last metrics cover up to ${latest}. Update performance before making decisions.` });
    }

    const cur = logsInRange(cLogs, { from: addDays(today, -6), to: today });
    const prev = logsInRange(cLogs, { from: addDays(today, -13), to: addDays(today, -7) });
    if (cur.length > 0) {
      const a = aggregateLogs(cur);
      const spend = a.spend.value ?? 0;
      const conv = (a.purchases.value ?? 0) + (a.leads.value ?? 0);
      const convKnown = a.purchases.value !== null || a.leads.value !== null;
      if (spend > 0 && convKnown && conv === 0) {
        alerts.push({ ...base, severity: "critical", title: `${c.name}: spend with zero conversions`, detail: `Spent ${spend.toFixed(2)} in the last 7 days with 0 recorded leads or purchases.` });
      }
      if (prev.length > 0) {
        const b = aggregateLogs(prev);
        const checks: [string, number | null, number | null, boolean][] = [
          ["CPA", a.cpa.value, b.cpa.value, true],
          ["Cost per lead", a.cost_per_lead.value, b.cost_per_lead.value, true],
          ["ROAS", a.roas.value, b.roas.value, false],
          ["CTR", a.ctr.value, b.ctr.value, false],
        ];
        for (const [label, now, before, lowerBetter] of checks) {
          if (now === null || before === null || before === 0) continue;
          const change = (now - before) / Math.abs(before);
          const worse = lowerBetter ? change > WORSEN_THRESHOLD : change < -WORSEN_THRESHOLD;
          if (worse) {
            alerts.push({
              ...base,
              severity: Math.abs(change) > 0.5 ? "high" : "medium",
              title: `${c.name}: ${label} ${change > 0 ? "up" : "down"} ${Math.round(Math.abs(change) * 100)}% week over week`,
              detail: `${label} moved from ${before.toFixed(2)} to ${now.toFixed(2)} (last 7 days vs previous 7). Investigate before changing budget.`,
            });
          }
        }
      }
    }
  }

  // ---- Clients -------------------------------------------------------------
  for (const cl of clients) {
    if (cl.archived_at) continue;
    const href = `/clients/${cl.id}`;
    if (cl.next_follow_up && cl.next_follow_up <= today && !["churned", "completed"].includes(cl.status)) {
      const overdue = daysBetween(cl.next_follow_up, today);
      alerts.push({ kind: "client", severity: overdue > 2 ? "high" : "medium", clientId: cl.id, clientName: cl.client_name, href, title: `Follow up with ${cl.client_name}`, detail: overdue === 0 ? "Follow-up is due today." : `Follow-up was due ${overdue} day(s) ago.` });
    }
    if (cl.contract_end && cl.status === "active") {
      const left = daysBetween(today, cl.contract_end);
      if (left >= 0 && left <= 14) {
        alerts.push({ kind: "client", severity: left <= 5 ? "high" : "medium", clientId: cl.id, clientName: cl.client_name, href, title: `${cl.client_name}: contract ends in ${left} day(s)`, detail: `Contract end date ${cl.contract_end}. Plan renewal conversation and results summary.` });
      } else if (left < 0) {
        alerts.push({ kind: "client", severity: "medium", clientId: cl.id, clientName: cl.client_name, href, title: `${cl.client_name}: contract end date has passed`, detail: `Ended ${cl.contract_end} but client is still active. Update the contract dates or status.` });
      }
    }
    if (cl.status === "active" && !campaigns.some((c) => c.client_id === cl.id)) {
      alerts.push({ kind: "client", severity: "low", clientId: cl.id, clientName: cl.client_name, href: `${href}?tab=campaigns`, title: `${cl.client_name} has no campaigns recorded`, detail: "Add their campaigns so performance can be tracked." });
    }
    if (cl.status === "active" && !objectives.some((o) => o.client_id === cl.id)) {
      alerts.push({ kind: "objective", severity: "low", clientId: cl.id, clientName: cl.client_name, href: `${href}?tab=objectives`, title: `${cl.client_name} has no measurable objectives`, detail: "Add targets (e.g. leads, CPA, ROAS) so progress can be tracked." });
    }
  }

  // ---- Objectives ----------------------------------------------------------
  for (const o of objectives) {
    if (!activeClientIds.has(o.client_id)) continue;
    const p = evaluateObjective(o, logs.filter((l) => l.client_id === o.client_id), today);
    if (p.status === "behind" || p.status === "at_risk" || p.status === "missed") {
      alerts.push({
        kind: "objective",
        severity: p.status === "at_risk" ? "medium" : "high",
        clientId: o.client_id,
        clientName: name(o.client_id),
        href: `/clients/${o.client_id}?tab=objectives`,
        title: `${name(o.client_id)}: "${o.title}" — ${STATUS_LABEL[p.status]}`,
        detail: p.explanation,
      });
    }
  }

  // ---- Tasks ---------------------------------------------------------------
  for (const t of tasks) {
    if (t.status === "completed" || !t.due_date) continue;
    if (t.client_id && !activeClientIds.has(t.client_id)) continue;
    if (t.due_date < today) {
      alerts.push({ kind: "task", severity: t.priority === "urgent" || t.priority === "high" ? "high" : "medium", clientId: t.client_id, clientName: name(t.client_id), href: "/tasks", title: `Overdue: ${t.title}`, detail: `Was due ${t.due_date}${t.status === "blocked" ? " (blocked)" : ""}.` });
    }
  }

  // ---- Communication follow-ups -------------------------------------------
  for (const f of followUps) {
    if (!activeClientIds.has(f.client_id)) continue;
    if (!f.follow_up_date || f.follow_up_date <= addDays(today, 1)) {
      alerts.push({ kind: "follow_up", severity: f.follow_up_date && f.follow_up_date < today ? "high" : "medium", clientId: f.client_id, clientName: name(f.client_id), href: `/clients/${f.client_id}?tab=communications`, title: `Reply/follow up: ${name(f.client_id)}`, detail: f.summary.slice(0, 160) });
    }
  }

  // ---- Journal: changes due for review ------------------------------------
  for (const d of decisions) {
    if (!activeClientIds.has(d.client_id)) continue;
    if (d.outcome === "pending" && d.review_date && d.review_date <= today) {
      alerts.push({ kind: "journal", severity: "medium", clientId: d.client_id, clientName: name(d.client_id), href: `/clients/${d.client_id}?tab=strategy`, title: `Review result of change: ${d.what_changed.slice(0, 60)}`, detail: `Review date ${d.review_date}. Record the actual result and lessons learned.` });
    }
  }

  return alerts.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}
