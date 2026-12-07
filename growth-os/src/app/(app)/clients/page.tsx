import Link from "next/link";
import { Plus, Search, Users } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, Options } from "@/components/ui/select";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { ClientStatusBadge } from "@/components/status-badges";
import { CLIENT_STATUSES, PLATFORMS, labelOf } from "@/lib/constants";
import { listClients } from "@/lib/data";
import { formatMoney } from "@/lib/metrics";
import { requireUser } from "@/lib/supabase/server";
import { num } from "@/lib/types";
import { formatDate } from "@/lib/utils";

export const metadata = { title: "Clients" };

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; archived?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await requireUser();
  const archived = sp.archived === "1";
  const clients = await listClients(supabase, { q: sp.q, status: sp.status, archived });
  const { data: campaignCounts } = await supabase.from("campaigns").select("client_id, status");
  const activeCount = new Map<string, number>();
  for (const c of campaignCounts ?? []) if (c.status === "active") activeCount.set(c.client_id, (activeCount.get(c.client_id) ?? 0) + 1);

  return (
    <>
      <PageHeader
        title="Clients"
        description={archived ? "Archived clients" : `${clients.length} client${clients.length === 1 ? "" : "s"}`}
        actions={
          <Button asChild>
            <Link href="/clients/new"><Plus /> New client</Link>
          </Button>
        }
      />
      <form className="mb-4 flex flex-col gap-2 sm:flex-row" role="search">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input name="q" defaultValue={sp.q} placeholder="Search by name, business or industry" className="pl-9" />
        </div>
        <NativeSelect name="status" defaultValue={sp.status ?? ""} className="sm:w-44">
          <Options items={CLIENT_STATUSES} placeholder="All statuses" />
        </NativeSelect>
        <NativeSelect name="archived" defaultValue={archived ? "1" : ""} className="sm:w-40">
          <option value="">Current</option>
          <option value="1">Archived</option>
        </NativeSelect>
        <Button type="submit" variant="outline">Filter</Button>
      </form>

      {clients.length === 0 ? (
        <EmptyState
          icon={Users}
          title={sp.q || sp.status || archived ? "No clients match" : "No clients yet"}
          description={sp.q || sp.status || archived ? "Try a different search or filter." : "Add your first client to start tracking campaigns, objectives and tasks."}
          action={!sp.q && !archived ? <Button asChild><Link href="/clients/new"><Plus /> Add client</Link></Button> : undefined}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-white">
          <Table>
            <THead>
              <TR>
                <TH>Client</TH>
                <TH>Status</TH>
                <TH className="hidden md:table-cell">Platforms</TH>
                <TH className="hidden md:table-cell">Active campaigns</TH>
                <TH className="hidden lg:table-cell">Ad budget / mo</TH>
                <TH className="hidden lg:table-cell">Contract ends</TH>
                <TH className="hidden sm:table-cell">Next follow-up</TH>
              </TR>
            </THead>
            <TBody>
              {clients.map((c) => (
                <TR key={c.id}>
                  <TD>
                    <Link href={`/clients/${c.id}`} className="font-medium text-navy hover:text-brand">{c.client_name}</Link>
                    <div className="text-xs text-muted-foreground">{[c.business_name, c.industry].filter(Boolean).join(" · ") || "—"}</div>
                  </TD>
                  <TD><ClientStatusBadge status={c.status} /></TD>
                  <TD className="hidden text-xs text-muted-foreground md:table-cell">{c.ad_platforms.map((p) => labelOf(PLATFORMS, p)).join(", ") || "—"}</TD>
                  <TD className="hidden md:table-cell">{activeCount.get(c.id) ?? 0}</TD>
                  <TD className="hidden lg:table-cell">{formatMoney(num(c.ad_budget), c.currency)}</TD>
                  <TD className="hidden lg:table-cell">{formatDate(c.contract_end)}</TD>
                  <TD className="hidden sm:table-cell">{formatDate(c.next_follow_up)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </div>
      )}
    </>
  );
}
