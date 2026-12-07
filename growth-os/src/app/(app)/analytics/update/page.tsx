import { PageHeader } from "@/components/page-header";
import { PerformanceUpdateForm } from "@/components/performance/update-form";
import { clientOptions } from "@/lib/data";
import { isAiConfigured } from "@/lib/ai/client";
import { requireUser } from "@/lib/supabase/server";
import { todayISO } from "@/lib/utils";

export const metadata = { title: "Performance update" };

export default async function UpdatePage({ searchParams }: { searchParams: Promise<{ client?: string; campaign?: string }> }) {
  const sp = await searchParams;
  const { supabase, userId } = await requireUser();
  const [clients, campaigns] = await Promise.all([clientOptions(supabase), supabase.from("campaigns").select("id, name, client_id, status, platform").order("name")]);
  return (
    <>
      <PageHeader title="Performance update" description="Log metrics manually or from a screenshot, and record what changed." />
      <PerformanceUpdateForm
        clients={clients.map((c) => ({ id: c.id, name: c.client_name }))}
        campaigns={campaigns.data ?? []}
        defaultClientId={sp.client}
        defaultCampaignId={sp.campaign}
        today={todayISO()}
        userId={userId}
        aiConfigured={isAiConfigured()}
      />
    </>
  );
}
