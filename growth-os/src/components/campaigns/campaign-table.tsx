import Link from "next/link";
import { Megaphone } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { CampaignStatusBadge, PlatformBadge } from "@/components/status-badges";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { aggregateLogs, formatMetric, formatMoney, addDays } from "@/lib/metrics";
import { num, type Campaign, type PerformanceLog } from "@/lib/types";
import { formatDate } from "@/lib/utils";

type C = Campaign & { clients?: { client_name: string; currency: string } | null };

/** Campaign list with last-7-day results calculated from logged data. */
export function CampaignTable({ campaigns, logs, today, showClient = true, currency = "USD", emptyAction }: { campaigns: C[]; logs: PerformanceLog[]; today: string; showClient?: boolean; currency?: string; emptyAction?: React.ReactNode }) {
  if (campaigns.length === 0) {
    return <EmptyState icon={Megaphone} title="No campaigns" description="Create a campaign to start logging its performance." action={emptyAction} />;
  }
  const from = addDays(today, -6);
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-white">
      <Table>
        <THead>
          <TR>
            <TH>Campaign</TH>
            <TH>Status</TH>
            <TH className="hidden md:table-cell">Budget</TH>
            <TH className="text-right">Spend (7d)</TH>
            <TH className="hidden text-right sm:table-cell">Results (7d)</TH>
            <TH className="hidden text-right lg:table-cell">CPA / CPL (7d)</TH>
            <TH className="hidden text-right lg:table-cell">ROAS (7d)</TH>
            <TH className="hidden xl:table-cell">Last data</TH>
          </TR>
        </THead>
        <TBody>
          {campaigns.map((c) => {
            const cur = c.clients?.currency ?? currency;
            const cl = logs.filter((l) => l.campaign_id === c.id);
            const recent = cl.filter((l) => l.period_start >= from && l.period_end <= today);
            const a = recent.length ? aggregateLogs(recent) : null;
            const last = cl.reduce<string | null>((m, l) => (!m || l.period_end > m ? l.period_end : m), null);
            const purchases = a?.purchases.value ?? null;
            const leads = a?.leads.value ?? null;
            const results = purchases !== null && purchases > 0 ? `${purchases} purchases` : leads !== null ? `${leads} leads` : purchases !== null ? "0 purchases" : "—";
            const costPer = purchases !== null && purchases > 0 ? formatMetric("cpa", a!.cpa.value, cur) : leads !== null && leads > 0 ? formatMetric("cost_per_lead", a!.cost_per_lead.value, cur) : "—";
            return (
              <TR key={c.id}>
                <TD>
                  <Link href={`/campaigns/${c.id}`} className="font-medium text-navy hover:text-brand">{c.name}</Link>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <PlatformBadge platform={c.platform} other={c.platform_other} />
                    {showClient && c.clients?.client_name && <span>{c.clients.client_name}</span>}
                    {c.objective && <span>· {c.objective}</span>}
                  </div>
                </TD>
                <TD><CampaignStatusBadge status={c.status} /></TD>
                <TD className="hidden whitespace-nowrap text-sm md:table-cell">
                  {num(c.daily_budget) !== null ? `${formatMoney(num(c.daily_budget), cur)}/day` : num(c.total_budget) !== null ? `${formatMoney(num(c.total_budget), cur)} total` : "—"}
                </TD>
                <TD className="text-right tabular-nums">{a ? formatMetric("spend", a.spend.value, cur) : "—"}</TD>
                <TD className="hidden text-right sm:table-cell">{a ? results : "—"}</TD>
                <TD className="hidden text-right tabular-nums lg:table-cell">{a ? costPer : "—"}</TD>
                <TD className="hidden text-right tabular-nums lg:table-cell">{a ? formatMetric("roas", a.roas.value, cur) : "—"}</TD>
                <TD className="hidden text-sm text-muted-foreground xl:table-cell">{last ? formatDate(last) : "Never"}</TD>
              </TR>
            );
          })}
        </TBody>
      </Table>
    </div>
  );
}
