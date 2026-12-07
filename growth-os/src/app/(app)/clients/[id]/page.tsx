import Link from "next/link";
import type { ReactNode } from "react";
import { Bot, FileText, LineChart, MessageSquare, Pencil, Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/empty-state";
import { ClientStatusBadge, ObjectiveStatusBadge } from "@/components/status-badges";
import { ObjectiveCards } from "@/components/shared/objective-cards";
import { TaskList } from "@/components/shared/task-list";
import { JournalList, RecommendationList } from "@/components/shared/journal-list";
import { CommunicationDialog, DecisionDialog, ObjectiveDialog, RecommendationDialog, TaskDialog } from "@/components/shared/forms";
import { ActionButton, DeleteButton } from "@/components/shared/row-actions";
import { CampaignTable } from "@/components/campaigns/campaign-table";
import { LogTable } from "@/components/performance/log-table";
import { TrendChart } from "@/components/performance/trend-chart";
import { COMM_CHANNELS, COMM_TYPES, PLATFORMS, labelOf } from "@/lib/constants";
import { getClientBundle, clientOptions } from "@/lib/data";
import { deleteCommunication, setFollowUpDone } from "@/lib/actions/journal";
import { evaluateObjective } from "@/lib/objectives";
import { aggregateLogs, formatMetric, formatMoney, logsInRange, presetRanges } from "@/lib/metrics";
import { requireUser } from "@/lib/supabase/server";
import { num } from "@/lib/types";
import { cn, formatDate, todayISO } from "@/lib/utils";
import { ArchiveClientButton, DeleteClientButton } from "./client-actions";

const TABS = [
  ["overview", "Overview"], ["objectives", "Objectives"], ["campaigns", "Campaigns"], ["performance", "Performance history"],
  ["tasks", "Tasks"], ["strategy", "Strategy & decisions"], ["communications", "Communications"], ["reports", "Reports"],
] as const;

function Detail({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-wrap text-sm text-foreground">{value || <span className="text-muted-foreground/70">Not set</span>}</dd>
    </div>
  );
}

export default async function ClientPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const { tab = "overview" } = await searchParams;
  const { supabase } = await requireUser();
  const today = todayISO();
  const b = await getClientBundle(supabase, id);
  const { client: c } = b;
  const cur = c.currency;
  const campOpts = b.campaigns.map((x) => ({ id: x.id, name: x.name }));
  const clients = (await clientOptions(supabase)).map((x) => ({ id: x.id, name: x.client_name }));
  const campNames = new Map(b.campaigns.map((x) => [x.id, x.name]));
  const openTasks = b.tasks.filter((t) => t.status !== "completed");

  return (
    <>
      <PageHeader
        title={c.client_name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <ClientStatusBadge status={c.status} />
            {c.archived_at && <Badge variant="warning">Archived</Badge>}
            {[c.business_name, c.industry].filter(Boolean).join(" · ")}
          </span>
        }
        actions={
          <>
            <Button asChild variant="outline" size="sm"><Link href={`/assistant?client=${c.id}`}><Bot /> Ask AI</Link></Button>
            <Button asChild variant="outline" size="sm"><Link href={`/analytics/update?client=${c.id}`}><LineChart /> Add performance</Link></Button>
            <Button asChild size="sm"><Link href={`/clients/${c.id}/edit`}><Pencil /> Edit</Link></Button>
            <ArchiveClientButton id={c.id} archived={!!c.archived_at} name={c.client_name} />
            <DeleteClientButton id={c.id} name={c.client_name} />
          </>
        }
      />

      <nav className="-mx-4 mb-6 overflow-x-auto px-4 sm:mx-0 sm:px-0" aria-label="Client sections">
        <div className="flex min-w-max gap-1 border-b border-border">
          {TABS.map(([key, label]) => (
            <Link
              key={key}
              href={`/clients/${c.id}?tab=${key}`}
              className={cn("border-b-2 px-3 py-2 text-sm transition-colors", tab === key ? "border-brand font-medium text-brand" : "border-transparent text-muted-foreground hover:text-navy")}
            >
              {label}
            </Link>
          ))}
        </div>
      </nav>

      {tab === "overview" && <OverviewTab b={b} today={today} />}

      {tab === "objectives" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">Ad metrics alone don&apos;t prove business success — record real outcomes (qualified leads, closed sales) where you can.</p>
            <ObjectiveDialog clientId={c.id} />
          </div>
          <ObjectiveCards objectives={b.objectives} logs={b.logs} today={today} clientId={c.id} />
        </div>
      )}

      {tab === "campaigns" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button asChild size="sm"><Link href={`/campaigns/new?client=${c.id}`}><Plus /> New campaign</Link></Button>
          </div>
          <CampaignTable campaigns={b.campaigns} logs={b.logs} today={today} showClient={false} currency={cur} />
        </div>
      )}

      {tab === "performance" && (
        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>Daily trend (all campaigns)</CardTitle></CardHeader>
            <CardContent><TrendChart logs={b.logs} currency={cur} /></CardContent>
          </Card>
          <div className="flex justify-end">
            <Button asChild size="sm"><Link href={`/analytics/update?client=${c.id}`}><Plus /> Add performance update</Link></Button>
          </div>
          <LogTable logs={b.logs} campaignNames={campNames} currency={cur} />
        </div>
      )}

      {tab === "tasks" && (
        <div className="space-y-4">
          <div className="flex justify-end"><TaskDialog clients={clients} campaigns={campOpts} defaultClientId={c.id} /></div>
          <TaskList tasks={b.tasks} today={today} clients={clients} campaigns={campOpts} showClient={false} emptyText="No tasks for this client yet." />
        </div>
      )}

      {tab === "strategy" && (
        <div className="grid gap-8 xl:grid-cols-2">
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-navy">Campaign journal</h2>
              <DecisionDialog clientId={c.id} campaigns={campOpts} today={today} />
            </div>
            <JournalList decisions={b.decisions} campaigns={campOpts} clientId={c.id} today={today} />
          </section>
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-navy">Recommendations</h2>
              <RecommendationDialog clientId={c.id} campaigns={campOpts} />
            </div>
            <RecommendationList recs={b.recommendations} campaigns={campOpts} />
          </section>
        </div>
      )}

      {tab === "communications" && (
        <div className="space-y-4">
          <div className="flex justify-end"><CommunicationDialog clientId={c.id} today={today} /></div>
          {b.comms.length === 0 ? (
            <EmptyState icon={MessageSquare} title="No communications logged" description="Record client feedback, requests, approvals and objective changes so nothing gets forgotten." />
          ) : (
            <ul className="space-y-3">
              {b.comms.map((m) => (
                <li key={m.id}>
                  <Card>
                    <CardContent className="pt-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          <span className="font-medium text-navy">{formatDate(m.comm_date)}</span>
                          <Badge variant="outline">{labelOf(COMM_CHANNELS, m.channel)}</Badge>
                          <Badge variant="secondary">{labelOf(COMM_TYPES, m.comm_type)}</Badge>
                          <span>{m.direction === "inbound" ? "From client" : "To client"}</span>
                          {m.follow_up_required && (
                            <Badge variant={m.follow_up_done ? "success" : "warning"}>
                              {m.follow_up_done ? "Followed up" : `Follow up${m.follow_up_date ? ` by ${formatDate(m.follow_up_date)}` : ""}`}
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          {m.follow_up_required && (
                            <ActionButton variant="outline" size="sm" action={setFollowUpDone.bind(null, m.id, !m.follow_up_done)}>
                              {m.follow_up_done ? "Reopen" : "Mark followed up"}
                            </ActionButton>
                          )}
                          <DeleteButton action={deleteCommunication.bind(null, m.id)} what="communication" />
                        </div>
                      </div>
                      <p className="mt-2 whitespace-pre-wrap text-sm">{m.summary}</p>
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === "reports" && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button asChild size="sm"><Link href={`/reports/new?client=${c.id}`}><Plus /> New report</Link></Button>
          </div>
          {b.reports.length === 0 ? (
            <EmptyState icon={FileText} title="No reports yet" description="Generate a weekly or monthly report from recorded data." />
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-white">
              {b.reports.map((r) => (
                <li key={r.id} className="flex items-center justify-between px-4 py-3">
                  <div>
                    <Link href={`/reports/${r.id}`} className="font-medium text-navy hover:text-brand">{r.title}</Link>
                    <p className="text-xs text-muted-foreground">{formatDate(r.period_start)} – {formatDate(r.period_end)} · {r.report_type}</p>
                  </div>
                  <Badge variant={r.status === "final" ? "success" : "secondary"}>{r.status === "final" ? "Final" : "Draft"}</Badge>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

    </>
  );

  function OverviewTab({ b, today }: { b: Awaited<ReturnType<typeof getClientBundle>>; today: string }) {
    const [last7] = presetRanges("last7", today);
    const recent = logsInRange(b.logs, last7);
    const agg = recent.length ? aggregateLogs(recent) : null;
    const activeCamps = b.campaigns.filter((x) => x.status === "active").length;
    const lastLog = b.logs[0]?.period_end ?? null;
    return (
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader><CardTitle>Business context</CardTitle></CardHeader>
            <CardContent>
              <dl className="grid gap-4 sm:grid-cols-2">
                <Detail label="Primary objective" value={c.primary_objective} />
                <Detail label="Secondary objectives" value={c.secondary_objectives} />
                <Detail label="Product / service" value={c.product_service} />
                <Detail label="Price" value={num(c.product_price) !== null ? formatMoney(num(c.product_price), cur) : null} />
                <Detail label="Offer" value={c.offer_description} />
                <Detail label="Target audience" value={c.target_audience} />
                <Detail label="Target location" value={c.target_location} />
                <Detail label="Platforms" value={c.ad_platforms.map((p) => labelOf(PLATFORMS, p)).join(", ")} />
                <Detail label="Target KPIs" value={c.target_kpis} />
                <Detail label="Current challenges" value={c.current_challenges} />
                <Detail label="Client expectations" value={c.client_expectations} />
                <Detail label="Important notes" value={c.notes} />
              </dl>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Last 7 days</CardTitle>
              <p className="text-xs text-muted-foreground">{lastLog ? `Latest data covers up to ${formatDate(lastLog)}` : "No performance logged yet"}</p>
            </CardHeader>
            <CardContent>
              {agg ? (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  {(["spend", "leads", "purchases", "revenue", "cpa", "cost_per_lead", "roas", "ctr"] as const).map((k) => (
                    <div key={k}>
                      <p className="text-xs text-muted-foreground">{k === "cpa" ? "CPA" : k === "cost_per_lead" ? "Cost per lead" : k === "roas" ? "ROAS" : k === "ctr" ? "CTR" : k[0].toUpperCase() + k.slice(1)}</p>
                      <p className={cn("text-lg font-semibold text-navy tabular-nums", agg[k].origin === "calculated" && "italic")}>{formatMetric(k, agg[k].value, cur)}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No metrics logged in the last 7 days — this needs updating before any performance conclusions.</p>
              )}
            </CardContent>
          </Card>
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>Account</CardTitle></CardHeader>
            <CardContent>
              <dl className="grid gap-3">
                <Detail label="Contact" value={[c.contact_name, c.contact_email, c.contact_phone].filter(Boolean).join("\n")} />
                <Detail label="Website" value={c.website ? <a href={c.website.startsWith("http") ? c.website : `https://${c.website}`} target="_blank" rel="noreferrer" className="text-brand underline">{c.website}</a> : null} />
                <Detail label="Social" value={c.social_accounts} />
                <Detail label="Management fee" value={num(c.monthly_fee) !== null ? `${formatMoney(num(c.monthly_fee), cur)} / month` : null} />
                <Detail label="Ad budget" value={num(c.ad_budget) !== null ? `${formatMoney(num(c.ad_budget), cur)} / month` : null} />
                <Detail label="Contract" value={c.contract_start || c.contract_end ? `${formatDate(c.contract_start)} – ${formatDate(c.contract_end)}` : null} />
                <Detail label="Service duration" value={c.service_duration} />
                <Detail label="Next follow-up" value={c.next_follow_up ? formatDate(c.next_follow_up) : null} />
                <Detail label="Campaigns" value={`${b.campaigns.length} total · ${activeCamps} active`} />
                <Detail label="Open tasks" value={String(openTasks.length)} />
              </dl>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Objectives</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {b.objectives.length === 0 && <p className="text-sm text-muted-foreground">No measurable objectives set.</p>}
              {b.objectives.map((o) => {
                const p = evaluateObjective(o, b.logs, today);
                return (
                  <div key={o.id} className="flex items-start justify-between gap-2">
                    <p className="text-sm">{o.title}</p>
                    <ObjectiveStatusBadge status={p.status} />
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }
}
