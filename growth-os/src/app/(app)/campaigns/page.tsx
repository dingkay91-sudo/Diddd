import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, Options } from "@/components/ui/select";
import { CampaignTable } from "@/components/campaigns/campaign-table";
import { CAMPAIGN_STATUSES, PLATFORMS } from "@/lib/constants";
import { clientOptions, listCampaigns, listLogs } from "@/lib/data";
import { addDays } from "@/lib/metrics";
import { requireUser } from "@/lib/supabase/server";
import { todayISO } from "@/lib/utils";

export const metadata = { title: "Campaigns" };

export default async function CampaignsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; platform?: string; client?: string }> }) {
  const sp = await searchParams;
  const { supabase } = await requireUser();
  const today = todayISO();
  const [campaigns, clients, logs] = await Promise.all([
    listCampaigns(supabase, { q: sp.q, status: sp.status, platform: sp.platform, clientId: sp.client }),
    clientOptions(supabase),
    listLogs(supabase, { from: addDays(today, -60) }),
  ]);
  return (
    <>
      <PageHeader
        title="Campaigns"
        description="Statuses here are for tracking only — nothing in this app edits your live ad accounts."
        actions={<Button asChild><Link href="/campaigns/new"><Plus /> New campaign</Link></Button>}
      />
      <form className="mb-4 grid gap-2 sm:grid-cols-[1fr_auto_auto_auto_auto]" role="search">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input name="q" defaultValue={sp.q} placeholder="Search campaigns" className="pl-9" />
        </div>
        <NativeSelect name="client" defaultValue={sp.client ?? ""}>
          <option value="">All clients</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.client_name}</option>)}
        </NativeSelect>
        <NativeSelect name="status" defaultValue={sp.status ?? ""}><Options items={CAMPAIGN_STATUSES} placeholder="All statuses" /></NativeSelect>
        <NativeSelect name="platform" defaultValue={sp.platform ?? ""}><Options items={PLATFORMS} placeholder="All platforms" /></NativeSelect>
        <Button type="submit" variant="outline">Filter</Button>
      </form>
      <CampaignTable
        campaigns={campaigns}
        logs={logs}
        today={today}
        emptyAction={<Button asChild><Link href="/campaigns/new"><Plus /> New campaign</Link></Button>}
      />
    </>
  );
}
