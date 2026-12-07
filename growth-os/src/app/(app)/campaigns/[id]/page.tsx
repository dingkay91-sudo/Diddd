import Link from "next/link";
import type { ReactNode } from "react";
import { Bot, LineChart, Pencil } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CampaignStatusBadge, PlatformBadge } from "@/components/status-badges";
import { ActionSelect, DeleteButton } from "@/components/shared/row-actions";
import { DecisionDialog, RecommendationDialog, TaskDialog } from "@/components/shared/forms";
import { JournalList, RecommendationList } from "@/components/shared/journal-list";
import { TaskList } from "@/components/shared/task-list";
import { LogTable } from "@/components/performance/log-table";
import { TrendChart } from "@/components/performance/trend-chart";
import { ComparisonTable } from "@/components/performance/comparison";
import { CAMPAIGN_STATUSES } from "@/lib/constants";
import { deleteCampaign, setCampaignStatus } from "@/lib/actions/campaigns";
import { clientOptions, getCampaign, listLogs } from "@/lib/data";
import { aggregateLogs, formatMoney, logsInRange, presetRanges, type ComparePreset } from "@/lib/metrics";
import { requireUser } from "@/lib/supabase/server";
import { METRIC_KEYS, num } from "@/lib/types";
import { cn, formatDate, todayISO } from "@/lib/utils";

const PRESETS: [ComparePreset, string][] = [["day", "Today vs yesterday"], ["week", "This week vs last"], ["last7", "Last 7 vs prior 7"], ["month", "This month vs last"], ["last30", "Last 30 vs prior 30"]];

function D({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-wrap text-sm">{value || <span className="text-muted-foreground/70">Not set</span>}</dd>
    </div>
  );
}

export default async function CampaignPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ compare?: string; vs?: string; ca?: string; cb?: string; all?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { supabase } = await requireUser();
  const today = todayISO();
  const { campaign: c, logs, decisions, recommendations, tasks } = await getCampaign(supabase, id);
  const cur = c.clients?.currency ?? "USD";
  const clients = (await clientOptions(supabase)).map((x) => ({ id: x.id, name: x.client_name }));
  const { data: siblings } = await supabase.from("campaigns").select("id, name").eq("client_id", c.client_id).neq("id", c.id).order("created_at", { ascending: false });
  const campOpts = [{ id: c.id, name: c.name }, ...(siblings ?? [])];

  const preset = (PRESETS.find(([p]) => p === sp.compare)?.[0] ?? "last7") as ComparePreset;
  const [ra, rb] = presetRanges(preset, today);
  const la = logsInRange(logs, ra);
  const lb = logsInRange(logs, rb);

  // Creative vs creative
  const creatives = [...new Set(logs.map((l) => l.creative_label).filter(Boolean))] as string[];
  const ca = sp.ca && creatives.includes(sp.ca) ? sp.ca : creatives[0];
  const cb = sp.cb && creatives.includes(sp.cb) ? sp.cb : creatives[1];
  const lca = logs.filter((l) => l.creative_label === ca);
  const lcb = logs.filter((l) => l.creative_label === cb);

  // Campaign vs another campaign (all-time totals)
  const vs = sp.vs && siblings?.some((s) => s.id === sp.vs) ? sp.vs : siblings?.[0]?.id;
  const vsLogs = vs ? await listLogs(supabase, { campaignId: vs }) : [];
  const vsName = siblings?.find((s) => s.id === vs)?.name ?? "";

  const qs = (patch: Record<string, string>) => {
    const p = new URLSearchParams({ ...(sp as Record<string, string>), ...patch });
    return `/campaigns/${c.id}?${p.toString()}`;
  };

  return (
    <>
      <PageHeader
        title={c.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <CampaignStatusBadge status={c.status} />
            <PlatformBadge platform={c.platform} other={c.platform_other} />
            <Link className="hover:text-brand" href={`/clients/${c.client_id}`}>{c.clients?.client_name}</Link>
          </span>
        }
        actions={
          <>
            <ActionSelect label="Campaign status" value={c.status} options={CAMPAIGN_STATUSES} onChangeAction={setCampaignStatus.bind(null, c.id)} />
            <Button asChild variant="outline" size="sm"><Link href={`/assistant?client=${c.client_id}&campaign=${c.id}`}><Bot /> Analyze with AI</Link></Button>
            <Button asChild variant="outline" size="sm"><Link href={`/analytics/update?client=${c.client_id}&campaign=${c.id}`}><LineChart /> Add performance</Link></Button>
            <Button asChild size="sm"><Link href={`/campaigns/${c.id}/edit`}><Pencil /> Edit</Link></Button>
            <DeleteButton action={deleteCampaign.bind(null, c.id, c.client_id)} what="campaign and its performance logs (journal entries are kept)" label="Delete" />
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Performance trend</CardTitle></CardHeader>
          <CardContent><TrendChart logs={logs} currency={cur} initial="spend" /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Setup</CardTitle></CardHeader>
          <CardContent>
            <dl className="grid gap-3">
              <D label="Objective" value={c.objective} />
              <D label="Optimization goal" value={c.optimization_goal} />
              <D label="Dates" value={c.start_date || c.end_date ? `${formatDate(c.start_date)} – ${formatDate(c.end_date)}` : null} />
              <D label="Budget" value={[num(c.daily_budget) !== null ? `${formatMoney(num(c.daily_budget), cur)}/day` : null, num(c.total_budget) !== null ? `${formatMoney(num(c.total_budget), cur)} total` : null].filter(Boolean).join(" · ")} />
              <D label="Audience" value={c.target_audience} />
              <D label="Creative type" value={c.creative_type} />
              <D label="Offer" value={c.offer} />
              <D label="Destination" value={c.landing_page} />
              <D label="Strategy" value={c.strategy} />
              <D label="Notes" value={c.notes} />
            </dl>
          </CardContent>
        </Card>
      </div>

      <section className="mt-8 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold text-navy">Period comparison</h2>
          <div className="flex flex-wrap gap-1">
            {PRESETS.map(([p, label]) => (
              <Link key={p} href={qs({ compare: p })} className={cn("rounded-md border px-2.5 py-1 text-xs", p === preset ? "border-brand bg-brand/10 text-brand" : "border-border bg-white text-muted-foreground hover:text-navy")}>{label}</Link>
            ))}
          </div>
        </div>
        <ComparisonTable a={la.length ? aggregateLogs(la) : null} b={lb.length ? aggregateLogs(lb) : null} labelA={ra.label} labelB={rb.label} countA={la.length} countB={lb.length} currency={cur} />
      </section>

      <div className="mt-8 grid gap-8 xl:grid-cols-2">
        <section className="space-y-3">
          <h2 className="font-semibold text-navy">Creative vs creative</h2>
          {creatives.length < 2 ? (
            <p className="rounded-lg border border-dashed border-border bg-white p-4 text-sm text-muted-foreground">Label performance logs with a creative name (e.g. &quot;UGC v2&quot;) to compare creatives. {creatives.length === 1 ? `Only "${creatives[0]}" is labelled so far.` : ""}</p>
          ) : (
            <>
              <form className="flex flex-wrap gap-2 text-sm">
                {Object.entries(sp).filter(([k]) => !["ca", "cb"].includes(k)).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
                <select name="ca" defaultValue={ca} className="h-8 rounded-md border border-border bg-white px-2">{creatives.map((x) => <option key={x}>{x}</option>)}</select>
                <span className="self-center text-muted-foreground">vs</span>
                <select name="cb" defaultValue={cb} className="h-8 rounded-md border border-border bg-white px-2">{creatives.map((x) => <option key={x}>{x}</option>)}</select>
                <Button size="sm" variant="outline">Compare</Button>
              </form>
              <ComparisonTable a={lca.length ? aggregateLogs(lca) : null} b={lcb.length ? aggregateLogs(lcb) : null} labelA={ca} labelB={cb} countA={lca.length} countB={lcb.length} currency={cur} />
            </>
          )}
        </section>
        <section className="space-y-3">
          <h2 className="font-semibold text-navy">This campaign vs another (all-time)</h2>
          {!siblings?.length ? (
            <p className="rounded-lg border border-dashed border-border bg-white p-4 text-sm text-muted-foreground">This client has no other campaigns to compare against.</p>
          ) : (
            <>
              <form className="flex flex-wrap gap-2 text-sm">
                {Object.entries(sp).filter(([k]) => k !== "vs").map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
                <select name="vs" defaultValue={vs} className="h-8 rounded-md border border-border bg-white px-2">{siblings.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
                <Button size="sm" variant="outline">Compare</Button>
              </form>
              <ComparisonTable a={logs.length ? aggregateLogs(logs) : null} b={vsLogs.length ? aggregateLogs(vsLogs) : null} labelA="This campaign" labelB={vsName} countA={logs.length} countB={vsLogs.length} currency={cur} />
            </>
          )}
        </section>
      </div>

      <section className="mt-8 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-navy">Performance history</h2>
          <Link href={qs({ all: sp.all === "1" ? "0" : "1" })} className="text-xs text-brand">{sp.all === "1" ? "Show key metrics" : "Show all metrics"}</Link>
        </div>
        <LogTable logs={logs} currency={cur} columns={sp.all === "1" ? [...METRIC_KEYS] : undefined} />
      </section>

      <div className="mt-8 grid gap-8 xl:grid-cols-2">
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-navy">Journal</h2>
            <DecisionDialog clientId={c.client_id} campaigns={campOpts} defaultCampaignId={c.id} today={today} />
          </div>
          <JournalList decisions={decisions} campaigns={campOpts} clientId={c.client_id} today={today} />
        </section>
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-navy">Recommendations</h2>
            <RecommendationDialog clientId={c.client_id} campaigns={campOpts} />
          </div>
          <RecommendationList recs={recommendations} campaigns={campOpts} />
        </section>
      </div>

      <section className="mt-8 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-navy">Tasks</h2>
          <TaskDialog clients={clients} campaigns={campOpts} defaultClientId={c.client_id} defaultCampaignId={c.id} />
        </div>
        <TaskList tasks={tasks} today={today} clients={clients} campaigns={campOpts} showClient={false} emptyText="No tasks linked to this campaign." />
      </section>
    </>
  );
}
