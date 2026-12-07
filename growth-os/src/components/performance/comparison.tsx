import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { compareMetric, METRIC_META, type MetricSet } from "@/lib/metrics";
import type { MetricKey } from "@/lib/types";
import { MetricCell } from "./log-table";

const DEFAULT_ROWS: MetricKey[] = [
  "spend", "impressions", "link_clicks", "ctr", "cpc", "cpm", "landing_page_views", "leads", "cost_per_lead",
  "add_to_carts", "initiate_checkouts", "purchases", "cpa", "revenue", "roas", "conversion_rate",
];

/** Side-by-side comparison of two aggregated metric sets. */
export function ComparisonTable({ a, b, labelA, labelB, countA, countB, currency, rows = DEFAULT_ROWS }: { a: MetricSet | null; b: MetricSet | null; labelA: string; labelB: string; countA: number; countB: number; currency: string; rows?: MetricKey[] }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-white">
      <Table>
        <THead>
          <TR>
            <TH>Metric</TH>
            <TH className="text-right">{labelA}<div className="font-normal normal-case tracking-normal">{countA} log{countA === 1 ? "" : "s"}</div></TH>
            <TH className="text-right">{labelB}<div className="font-normal normal-case tracking-normal">{countB} log{countB === 1 ? "" : "s"}</div></TH>
            <TH className="text-right">Change</TH>
          </TR>
        </THead>
        <TBody>
          {rows.map((k) => {
            const ma = a?.[k] ?? { value: null, origin: null };
            const mb = b?.[k] ?? { value: null, origin: null };
            if (ma.value === null && mb.value === null) return null;
            const ch = compareMetric(k, ma.value, mb.value);
            return (
              <TR key={k}>
                <TD className="text-sm">{METRIC_META[k].label}</TD>
                <TD className="text-right tabular-nums"><MetricCell k={k} m={ma} currency={currency} /></TD>
                <TD className="text-right tabular-nums"><MetricCell k={k} m={mb} currency={currency} /></TD>
                <TD className="text-right">
                  {ch.pct === null ? (
                    <span className="text-xs text-muted-foreground">n/a</span>
                  ) : (
                    <span className={`inline-flex items-center gap-1 text-sm tabular-nums ${ch.direction === "better" ? "text-success" : ch.direction === "worse" ? "text-destructive" : "text-muted-foreground"}`}>
                      {ch.pct > 0.005 ? <ArrowUpRight className="h-3.5 w-3.5" /> : ch.pct < -0.005 ? <ArrowDownRight className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
                      {(ch.pct * 100).toFixed(1)}%
                      <span className="sr-only">{ch.direction}</span>
                    </span>
                  )}
                </TD>
              </TR>
            );
          })}
        </TBody>
      </Table>
      {(!a || !b) && <p className="border-t border-border px-3 py-2 text-xs text-muted-foreground">One side has no logged data for this range — log performance to compare.</p>}
    </div>
  );
}
