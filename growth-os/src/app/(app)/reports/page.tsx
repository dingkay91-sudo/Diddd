import Link from "next/link";
import { FileText, Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { clientOptions, listReports } from "@/lib/data";
import { requireUser } from "@/lib/supabase/server";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Reports" };

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ client?: string }> }) {
  const { client } = await searchParams;
  const { supabase } = await requireUser();
  const [reports, clients] = await Promise.all([listReports(supabase, client), clientOptions(supabase)]);
  return (
    <>
      <PageHeader title="Reports" description="Weekly and monthly client reports — editable and exportable as PDF." actions={<Button asChild><Link href={`/reports/new${client ? `?client=${client}` : ""}`}><Plus /> New report</Link></Button>} />
      <form className="mb-4 flex gap-2">
        <select name="client" defaultValue={client ?? ""} className="h-9 rounded-md border border-border bg-white px-2 text-sm" aria-label="Filter by client">
          <option value="">All clients</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.client_name}</option>)}
        </select>
        <Button variant="outline" size="sm" className="h-9">Filter</Button>
      </form>
      {reports.length === 0 ? (
        <EmptyState icon={FileText} title="No reports yet" description="Create a report for a client and period. Metrics come from your logs; the narrative only uses recorded work." action={<Button asChild><Link href="/reports/new"><Plus /> New report</Link></Button>} />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-white">
          <Table>
            <THead><TR><TH>Report</TH><TH>Client</TH><TH className="hidden sm:table-cell">Period</TH><TH>Status</TH><TH className="hidden md:table-cell">Updated</TH></TR></THead>
            <TBody>
              {reports.map((r) => (
                <TR key={r.id}>
                  <TD><Link href={`/reports/${r.id}`} className="font-medium text-navy hover:text-brand">{r.title}</Link></TD>
                  <TD>{r.clients?.client_name}</TD>
                  <TD className="hidden whitespace-nowrap sm:table-cell">{formatDate(r.period_start)} – {formatDate(r.period_end)}</TD>
                  <TD><Badge variant={r.status === "final" ? "success" : "secondary"}>{r.status === "final" ? "Final" : "Draft"}</Badge></TD>
                  <TD className="hidden text-muted-foreground md:table-cell">{formatDate(r.updated_at)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </div>
      )}
    </>
  );
}
