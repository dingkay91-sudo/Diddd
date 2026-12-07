import Link from "next/link";
import { AlertTriangle, Bell, CalendarClock, CheckSquare, Clock, Megaphone, ShieldCheck, Users } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { BriefingCard } from "@/components/overview/briefing";
import { isAiConfigured } from "@/lib/ai/client";
import type { Briefing } from "@/lib/ai/briefing";
import { addDays, daysBetween } from "@/lib/metrics";
import { SEVERITY_ORDER, type Severity } from "@/lib/insights";
import { loadWorkspace } from "@/lib/workspace";
import { requireUser } from "@/lib/supabase/server";
import { cn, formatDate, todayISO } from "@/lib/utils";

export const metadata = { title: "Overview" };

const SEV: Record<Severity, { label: string; cls: string; variant: "destructive" | "warning" | "default" | "secondary" }> = {
  critical: { label: "Critical", cls: "border-l-destructive", variant: "destructive" },
  high: { label: "High", cls: "border-l-warning", variant: "warning" },
  medium: { label: "Medium", cls: "border-l-brand", variant: "default" },
  low: { label: "Low", cls: "border-l-border", variant: "secondary" },
};

function Stat({ icon: Icon, label, value, href, tone }: { icon: typeof Users; label: string; value: number; href: string; tone?: "warn" | "bad" }) {
  return (
    <Link href={href} className="group">
      <Card className="h-full transition-shadow group-hover:shadow-md">
        <CardContent className="flex items-start justify-between pt-5">
          <div>
            <p className="text-xs font-medium text-muted-foreground">{label}</p>
            <p className={cn("mt-1 text-2xl font-semibold tabular-nums text-navy", tone === "bad" && value > 0 && "text-destructive", tone === "warn" && value > 0 && "text-warning")}>{value}</p>
          </div>
          <div className="rounded-lg bg-brand/10 p-2 text-brand"><Icon className="h-4 w-4" /></div>
        </CardContent>
      </Card>
    </Link>
  );
}

export default async function OverviewPage() {
  const { supabase, userId } = await requireUser();
  const today = todayISO();
  const ws = await loadWorkspace(supabase, today);
  const [{ data: briefingRow }, { count: pendingCount }] = await Promise.all([
    supabase.from("daily_briefings").select("content, created_at").eq("user_id", userId).eq("briefing_date", today).maybeSingle(),
    supabase.from("ai_proposals").select("id", { count: "exact", head: true }).eq("status", "pending"),
  ]);

  const activeClients = ws.clients.filter((c) => !c.archived_at && c.status === "active");
  const liveClientIds = new Set(ws.clients.filter((c) => !c.archived_at).map((c) => c.id));
  const running = ws.campaigns.filter((c) => c.status === "active" && liveClientIds.has(c.client_id));
  const attentionCampaigns = new Set(ws.alerts.filter((a) => a.campaignId).map((a) => a.campaignId));
  const openTasks = ws.tasks.filter((t) => !t.client_id || liveClientIds.has(t.client_id));
  const overdue = openTasks.filter((t) => t.due_date && t.due_date < today);
  const followUpClients = new Set([
    ...ws.clients.filter((c) => !c.archived_at && c.next_follow_up && c.next_follow_up <= today).map((c) => c.id),
    ...ws.followUps.filter((f) => liveClientIds.has(f.client_id) && (!f.follow_up_date || f.follow_up_date <= today)).map((f) => f.client_id),
  ]);
  const names = new Map(ws.clients.map((c) => [c.id, c.client_name]));

  type Deadline = { date: string; label: string; href: string; kind: string };
  const horizon = addDays(today, 14);
  const deadlines: Deadline[] = [
    ...openTasks.filter((t) => t.due_date && t.due_date >= today && t.due_date <= addDays(today, 7)).map((t) => ({ date: t.due_date!, label: t.title + (t.client_id ? ` · ${names.get(t.client_id)}` : ""), href: "/tasks", kind: "Task" })),
    ...ws.clients.filter((c) => !c.archived_at && c.contract_end && c.contract_end >= today && c.contract_end <= horizon).map((c) => ({ date: c.contract_end!, label: `${c.client_name} contract ends`, href: `/clients/${c.id}`, kind: "Contract" })),
    ...running.filter((c) => c.end_date && c.end_date >= today && c.end_date <= horizon).map((c) => ({ date: c.end_date!, label: `${c.name} scheduled end`, href: `/campaigns/${c.id}`, kind: "Campaign" })),
    ...ws.decisions.filter((d) => d.outcome === "pending" && d.review_date && d.review_date >= today && d.review_date <= addDays(today, 7) && liveClientIds.has(d.client_id)).map((d) => ({ date: d.review_date!, label: `Review: ${d.what_changed.slice(0, 50)}`, href: `/clients/${d.client_id}?tab=strategy`, kind: "Review" })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  const alerts = [...ws.alerts].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);

  return (
    <>
      <PageHeader title="Overview" description={`${formatDate(today, { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · here's where everything stands.`} />

      {ws.clients.length === 0 && (
        <Card className="mb-6 border-brand/30 bg-brand/5">
          <CardContent className="flex flex-col gap-3 pt-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-medium text-navy">Welcome to DIDI GROWTH OS</p>
              <p className="text-sm text-muted-foreground">Start by adding a client, their objectives and campaigns. Then log performance — the briefing and assistant work from what you record.</p>
            </div>
            <Button asChild><Link href="/clients/new">Add your first client</Link></Button>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <Stat icon={Users} label="Active clients" value={activeClients.length} href="/clients?status=active" />
        <Stat icon={Megaphone} label="Campaigns running" value={running.length} href="/campaigns?status=active" />
        <Stat icon={AlertTriangle} label="Need attention" value={attentionCampaigns.size} href="#actions" tone="warn" />
        <Stat icon={CheckSquare} label="Outstanding tasks" value={openTasks.length} href="/tasks" />
        <Stat icon={Clock} label="Overdue tasks" value={overdue.length} href="/tasks?view=overdue" tone="bad" />
        <Stat icon={Bell} label="Clients to follow up" value={followUpClients.size} href="/tasks" tone="warn" />
        <Stat icon={CalendarClock} label="Upcoming deadlines" value={deadlines.length} href="#deadlines" />
      </div>

      {(pendingCount ?? 0) > 0 && (
        <Link href="/tasks" className="mt-4 flex items-center gap-2 rounded-lg border border-brand/30 bg-brand/5 px-4 py-2.5 text-sm text-navy hover:bg-brand/10">
          <ShieldCheck className="h-4 w-4 text-brand" /> {pendingCount} AI suggestion{pendingCount === 1 ? "" : "s"} awaiting your approval
        </Link>
      )}

      <div className="mt-6">
        <BriefingCard briefing={(briefingRow?.content as Briefing) ?? null} generatedAt={briefingRow?.created_at ?? null} aiConfigured={isAiConfigured()} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_380px]">
        <Card id="actions">
          <CardHeader>
            <CardTitle>Action list</CardTitle>
            <CardDescription>Detected by rules from your data — ordered by urgency.</CardDescription>
          </CardHeader>
          <CardContent>
            {alerts.length === 0 ? (
              <p className="text-sm text-muted-foreground">{ws.clients.length ? "Nothing flagged. Keep performance logs current so problems surface early." : "Add clients and campaigns to start."}</p>
            ) : (
              <ul className="space-y-2">
                {alerts.slice(0, 40).map((a, i) => (
                  <li key={i}>
                    <Link href={a.href} className={cn("flex flex-col gap-1 rounded-lg border border-l-4 border-border bg-white px-3 py-2.5 hover:bg-muted/40 sm:flex-row sm:items-center sm:gap-3", SEV[a.severity].cls)}>
                      <Badge variant={SEV[a.severity].variant} className="w-fit">{SEV[a.severity].label}</Badge>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-navy">{a.title}</p>
                        <p className="text-xs text-muted-foreground">{a.detail}</p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card id="deadlines">
          <CardHeader>
            <CardTitle>Upcoming deadlines</CardTitle>
            <CardDescription>Tasks (7 days), reviews, campaign ends and contracts (14 days)</CardDescription>
          </CardHeader>
          <CardContent>
            {deadlines.length === 0 ? (
              <p className="text-sm text-muted-foreground">No upcoming deadlines.</p>
            ) : (
              <ul className="space-y-2.5">
                {deadlines.map((d, i) => {
                  const days = daysBetween(today, d.date);
                  return (
                    <li key={i}>
                      <Link href={d.href} className="flex items-start gap-3 hover:text-brand">
                        <div className="w-14 shrink-0 text-xs">
                          <p className={cn("font-medium", days === 0 ? "text-warning" : "text-navy")}>{days === 0 ? "Today" : days === 1 ? "Tomorrow" : `${days} days`}</p>
                          <p className="text-muted-foreground">{formatDate(d.date, { day: "numeric", month: "short" })}</p>
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm">{d.label}</p>
                          <p className="text-xs text-muted-foreground">{d.kind}</p>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
