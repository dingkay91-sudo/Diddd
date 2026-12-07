import { LineChart } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { SourceBadge } from "@/components/status-badges";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { computeLogMetrics, formatMetric, METRIC_META, type MetricValue } from "@/lib/metrics";
import { deletePerformanceLog } from "@/lib/actions/performance";
import type { MetricKey, PerformanceLog } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { DeleteButton } from "@/components/shared/row-actions";

export const COMPACT: MetricKey[] = ["spend", "impressions", "link_clicks", "ctr", "cpc", "leads", "cost_per_lead", "purchases", "cpa", "revenue", "roas"];

export function MetricCell({ k, m, currency }: { k: MetricKey; m: MetricValue; currency: string }) {
  if (m.value === null) return <span className="text-muted-foreground/60">—</span>;
  const calc = m.origin === "calculated";
  return (
    <span
      className={calc ? "italic text-muted-foreground" : undefined}
      title={calc ? `Calculated: ${METRIC_META[k].formula ?? ""}` : m.partial ? `Only ${m.coverage} log(s) had this value` : "Entered"}
    >
      {formatMetric(k, m.value, currency)}
      {calc && <sup className="ml-0.5 not-italic text-[9px] text-brand">c</sup>}
      {m.partial && <sup className="ml-0.5 text-[9px] text-warning">p</sup>}
    </span>
  );
}

export function LogTable({ logs, campaignNames, currency = "USD", columns = COMPACT }: { logs: PerformanceLog[]; campaignNames?: Map<string, string>; currency?: string; columns?: MetricKey[] }) {
  if (logs.length === 0) {
    return <EmptyState icon={LineChart} title="No performance logged" description="Add a performance update — enter metrics manually or upload an ads manager screenshot." />;
  }
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-white">
      <Table>
        <THead>
          <TR>
            <TH>Period</TH>
            {campaignNames && <TH>Campaign</TH>}
            <TH>Source</TH>
            {columns.map((k) => <TH key={k} className="text-right">{METRIC_META[k].label}</TH>)}
            <TH />
          </TR>
        </THead>
        <TBody>
          {logs.map((l) => {
            const m = computeLogMetrics(l);
            return (
              <TR key={l.id}>
                <TD className="whitespace-nowrap">
                  {l.period_start === l.period_end ? formatDate(l.period_start) : `${formatDate(l.period_start, { day: "numeric", month: "short" })} – ${formatDate(l.period_end)}`}
                  {l.creative_label && <div className="text-xs text-muted-foreground">Creative: {l.creative_label}</div>}
                  {l.notes && <div className="max-w-[220px] truncate text-xs text-muted-foreground" title={l.notes}>{l.notes}</div>}
                </TD>
                {campaignNames && <TD className="whitespace-nowrap">{campaignNames.get(l.campaign_id) ?? "—"}</TD>}
                <TD><SourceBadge source={l.data_source} /></TD>
                {columns.map((k) => (
                  <TD key={k} className="whitespace-nowrap text-right tabular-nums"><MetricCell k={k} m={m[k]} currency={currency} /></TD>
                ))}
                <TD><DeleteButton action={deletePerformanceLog.bind(null, l.id)} what="performance log" /></TD>
              </TR>
            );
          })}
        </TBody>
      </Table>
      <p className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
        <span className="italic">Italic</span> values marked <sup className="text-brand">c</sup> are calculated from entered inputs; all others were entered or confirmed by you. <sup className="text-warning">p</sup> = partial data.
      </p>
    </div>
  );
}
