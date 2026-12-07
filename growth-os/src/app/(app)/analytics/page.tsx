import Link from "next/link";
import { BarChart3, Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { EmptyState, InfoNotice } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/select";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { ComparisonTable } from "@/components/performance/comparison";
import { CompareBars, TrendChart } from "@/components/performance/trend-chart";
import { MetricCell } from "@/components/performance/log-table";
import { listCampaigns, listClients, listLogs } from "@/lib/data";
import { addDays, aggregateLogs, compareMetric, formatMetric, logsInRange, METRIC_META, presetRanges, type ComparePreset } from "@/lib/metrics";
import { requireUser } from "@/lib/supabase/server";
import type { MetricKey } from "@/lib/types";
import { cn, todayISO } from "@/lib/utils";

export const metadata = { title: "Performance Analytics" };

const RANGES: [ComparePreset, string][] = [["day", "Today"], ["week", "This week"], ["last7", "Last 7 days"], ["month", "This month"], ["last30", "Last 30 days"]];
const BAR_METRICS: MetricKey[] = ["spend", "leads", "cost_per_lead", "purchases", "cpa", "revenue", "roas", "ctr", "cpc", "conversion_rate"];

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ range?: string; client?: string; metric?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await requireUser();
  const today = todayISO();
  const range = (RANGES.find(([r]) => r === sp.range)?.[0] ?? "last7") as ComparePreset;
  const [cur, prev] = presetRanges(range, today);
  const metric = (BAR_METRICS.includes(sp.metric as MetricKey) ? sp.metric : "cpa") as MetricKey;

  const [clients, logs] = await Promise.all([listClients(supabase), listLogs(supabase, { from: addDays(today, -120) })]);
  const client = clients.find((c) => c.id === sp.client);
  const qs = (patch: Record<string, string>) => `/analytics?${new URLSearchParams({ ...(sp as Record<string, string>), ...patch }).toString()}`;

  if (clients.length === 0) {
    return (
      <>
        <PageHeader title="Performance Analytics" />
        <EmptyState icon={BarChart3} title="No data yet" description="Add a client and a campaign, then log performance to see analytics." action={<Button asChild><Link href="/clients/new">Add client</Link></Button>} />
      </>
    );
  }

  const header = (
    <PageHeader
      title="Performance Analytics"
      description={`${cur.label} (${cur.from} → ${cur.to}) compared with ${prev.label.toLowerCase()}`}
      actions={<Button asChild><Link href={`/analytics/update${client ? `?client=${client.id}` : ""}`}><Plus /> Performance update</Link></Button>}
    />
  );

  const filters = (
    <div className="mb-6 flex flex-wrap items-center gap-2">
      <div className="flex flex-wrap gap-1">
        {RANGES.map(([r, label]) => (
          <Link key={r} href={qs({ range: r })} className={cn("rounded-md border px-2.5 py-1 text-xs", r === range ? "border-brand bg-brand/10 text-brand" : "border-border bg-white text-muted-foreground hover:text-navy")}>{label}</Link>
        ))}
      </div>
      <form className="ml-auto flex gap-2">
        <input type="hidden" name="range" value={range} />
        <NativeSelect name="client" defaultValue={client?.id ?? ""} className="h-8 w-48 text-xs">
          <option value="">All clients</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.client_name}</option>)}
        </NativeSelect>
        <Button size="sm" variant="outline">Apply</Button>
      </form>
    </div>
  );

  // ---- Portfolio view ------------------------------------------------------
  if (!client) {
    const currencies = new Set(clients.map((c) => c.currency));
    return (
      <>
        {header}
        {filters}
        {currencies.size > 1 && <div className="mb-4"><InfoNotice>Clients use different currencies, so money metrics are not summed across clients.</InfoNotice></div>}
        <div className="overflow-hidden rounded-xl border border-border bg-white">
          <Table>
            <THead>
              <TR>
                <TH>Client</TH>
                <TH className="text-right">Spend</TH>
                <TH className="text-right">Leads</TH>
                <TH className="text-right">Cost/lead</TH>
                <TH className="text-right">Purchases</TH>
                <TH className="text-right">CPA</TH>
                <TH className="text-right">Revenue</TH>
                <TH className="text-right">ROAS</TH>
                <TH className="text-right">CPA vs prior</TH>
                <TH className="text-right">ROAS vs prior</TH>
              </TR>
            </THead>
            <TBody>
              {clients.map((c) => {
                const cl = logs.filter((l) => l.client_id === c.id);
                const a = logsInRange(cl, cur);
                const b = logsInRange(cl, prev);
                const A = a.length ? aggregateLogs(a) : null;
                const B = b.length ? aggregateLogs(b) : null;
                const ch = (k: MetricKey) => compareMetric(k, A?.[k].value ?? null, B?.[k].value ?? null);
                const Delta = ({ k }: { k: MetricKey }) => {
                  const d = ch(k);
                  return d.pct === null ? <span className="text-xs text-muted-foreground">n/a</span> : <span className={d.direction === "better" ? "text-success" : d.direction === "worse" ? "text-destructive" : "text-muted-foreground"}>{d.pct > 0 ? "+" : ""}{(d.pct * 100).toFixed(0)}%</span>;
                };
                return (
                  <TR key={c.id}>
                    <TD><Link href={qs({ client: c.id })} className="font-medium text-navy hover:text-brand">{c.client_name}</Link>{!A && <div className="text-xs text-muted-foreground">No data this period</div>}</TD>
                    {(["spend", "leads", "cost_per_lead", "purchases", "cpa", "revenue", "roas"] as MetricKey[]).map((k) => (
                      <TD key={k} className="text-right tabular-nums">{A ? <MetricCell k={k} m={A[k]} currency={c.currency} /> : "—"}</TD>
                    ))}
                    <TD className="text-right tabular-nums"><Delta k="cpa" /></TD>
                    <TD className="text-right tabular-nums"><Delta k="roas" /></TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Ratios are recalculated from summed inputs. Select a client for trends and campaign comparisons.</p>
      </>
    );
  }

  // ---- Single client view --------------------------------------------------
  const cl = logs.filter((l) => l.client_id === client.id);
  const a = logsInRange(cl, cur);
  const b = logsInRange(cl, prev);
  const A = a.length ? aggregateLogs(a) : null;
  const campaigns = await listCampaigns(supabase, { clientId: client.id });
  const tiles: MetricKey[] = ["spend", "leads", "purchases", "revenue", "cost_per_lead", "cpa", "roas", "ctr"];

  return (
    <>
      {header}
      {filters}
      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        {tiles.map((k) => {
          const B = b.length ? aggregateLogs(b) : null;
          const d = compareMetric(k, A?.[k].value ?? null, B?.[k].value ?? null);
          return (
            <Card key={k}>
              <CardContent className="pt-5">
                <p className="text-xs text-muted-foreground">{METRIC_META[k].label}</p>
                <p className={cn("mt-1 text-xl font-semibold tabular-nums text-navy", A?.[k].origin === "calculated" && "italic")}>{formatMetric(k, A?.[k].value ?? null, client.currency)}</p>
                <p className={cn("mt-0.5 text-xs", d.direction === "better" ? "text-success" : d.direction === "worse" ? "text-destructive" : "text-muted-foreground")}>
                  {d.pct === null ? "No comparison" : `${d.pct > 0 ? "+" : ""}${(d.pct * 100).toFixed(1)}% vs prior`}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Daily trend · {client.client_name}</CardTitle></CardHeader>
          <CardContent><TrendChart logs={cl.filter((l) => l.period_start >= addDays(today, -60))} currency={client.currency} initial="cpa" /></CardContent>
        </Card>
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle>Campaigns · {cur.label}</CardTitle>
              <form className="flex gap-1">
                <input type="hidden" name="range" value={range} />
                <input type="hidden" name="client" value={client.id} />
                <select name="metric" defaultValue={metric} className="h-8 rounded-md border border-border bg-white px-2 text-xs">
                  {BAR_METRICS.map((k) => <option key={k} value={k}>{METRIC_META[k].label}</option>)}
                </select>
                <Button size="sm" variant="outline">Show</Button>
              </form>
            </div>
          </CardHeader>
          <CardContent>
            <CompareBars
              currency={client.currency}
              metric={metric}
              rows={campaigns.map((k) => {
                const kl = a.filter((l) => l.campaign_id === k.id);
                return { name: k.name, value: kl.length ? aggregateLogs(kl)[metric].value : null };
              })}
            />
            {METRIC_META[metric].lowerIsBetter && <p className="mt-3 text-xs text-muted-foreground">Lower is better for {METRIC_META[metric].label}.</p>}
          </CardContent>
        </Card>
      </div>
      <section className="mt-6 space-y-3">
        <h2 className="font-semibold text-navy">{cur.label} vs {prev.label.toLowerCase()}</h2>
        <ComparisonTable a={A} b={b.length ? aggregateLogs(b) : null} labelA={cur.label} labelB={prev.label} countA={a.length} countB={b.length} currency={client.currency} />
      </section>
    </>
  );
}
